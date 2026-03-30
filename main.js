import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BeamSolver } from './solver.js?v=2';

const solver = new BeamSolver();
const loadColors = [0xEF4444, 0x3B82F6, 0x10B981, 0xF59E0B, 0x8B5CF6, 0xEC4899, 0x14B8A6];
let nextColorIndex = 1;
let loads = [{ id: Date.now(), position: 10, magnitude: 50, color: loadColors[0] }]; 

const btnAddLoad = document.getElementById('add-load-btn');
const loadsContainer = document.getElementById('loads-container');

const inputL = document.getElementById('beam-length');
const loadUnitSelect = document.getElementById('load-unit');

let currentUnit = 'kN';
const unitMultipliers = {
    'kN': 1000,
    'N': 1,
    'dyne': 1e-5
};

const resReactionForce = document.getElementById('res-reaction-force');
const resReactionMoment = document.getElementById('res-reaction-moment');
const criticalPointsBody = document.getElementById('critical-points-body');

const canvas = document.getElementById('canvas3d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(canvas.clientWidth, canvas.clientHeight);
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, canvas.clientWidth / canvas.clientHeight, 0.1, 1000);
camera.position.set(5, 5, 20);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(10, 20, 10);
dirLight.castShadow = true;
scene.add(dirLight);

const dirLight2 = new THREE.DirectionalLight(0xabcdef, 0.3);
dirLight2.position.set(-10, 10, -10);
scene.add(dirLight2);

const beamGroup = new THREE.Group();
scene.add(beamGroup);

const wallMat = new THREE.MeshStandardMaterial({ color: 0x8B4513, roughness: 0.9 }); 
const undeformedMat = new THREE.MeshStandardMaterial({ color: 0x71797E, metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.7 }); 
const deformedLineMat = new THREE.LineBasicMaterial({ color: 0x3B82F6, linewidth: 5 });
const wallGeometry = new THREE.BoxGeometry(1, 4, 4);
const wall = new THREE.Mesh(wallGeometry, wallMat);
wall.position.set(-0.5, 0, 0); 
wall.receiveShadow = true;
scene.add(wall);

let undeformedBeamMesh;
let deformedBeamMesh;
let arrowHelpers = [];
let axisHelpers = [];

const sfdCtx = document.getElementById('sfdChart').getContext('2d');
const bmdCtx = document.getElementById('bmdChart').getContext('2d');

Chart.defaults.color = '#94A3B8';
Chart.defaults.font.family = 'Inter';

const commonChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 300 },
    plugins: {
        legend: { display: false }
    },
    scales: {
        x: { 
            type: 'linear',
            grid: { color: 'rgba(255,255,255,0.05)' },
            title: { display: true, text: 'Position [m]', color: '#94A3B8' }
        },
        y: { 
            grid: { color: 'rgba(255,255,255,0.05)' } 
        }
    }
};

const sfdChart = new Chart(sfdCtx, {
    type: 'line',
    data: {
        labels: [],
        datasets: [{
            label: 'Shear Force (kN)',
            data: [],
            borderColor: '#EF4444',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            borderWidth: 2,
            fill: true,
            stepped: true, 
            pointRadius: 0
        }]
    },
    options: { ...commonChartOptions, plugins: { title: { display: true, text: 'Shear Force (V)', color: '#fff' } } }
});

const bmdChart = new Chart(bmdCtx, {
    type: 'line',
    data: {
        labels: [],
        datasets: [{
            label: 'Bending Moment (kNm)',
            data: [],
            borderColor: '#8B5CF6',
            backgroundColor: 'rgba(139, 92, 246, 0.1)',
            borderWidth: 2,
            fill: true,
            pointRadius: 0
        }]
    },
    options: { ...commonChartOptions, plugins: { title: { display: true, text: 'Bending Moment (M)', color: '#fff' } } }
});

function renderLoadsList() {
    loadsContainer.innerHTML = '';
    loads.forEach((load, index) => {
        const colorHex = '#' + load.color.toString(16).padStart(6, '0');
        const div = document.createElement('div');
        div.className = 'load-item';
        div.innerHTML = `
            <div class="load-color-indicator" style="background-color: ${colorHex};"></div>
            <div class="input-row">
                <div class="input-group">
                    <label>Pos (m)</label>
                    <input type="number" class="load-pos" data-id="${load.id}" value="${load.position}" step="0.5" min="0">
                </div>
                <div class="input-group">
                    <label>Load (<span class="lbl-f-unit">${currentUnit}</span>)</label>
                    <input type="number" class="load-mag" data-id="${load.id}" value="${parseFloat(load.magnitude.toFixed(5))}" step="5">
                </div>
            </div>
            <button class="btn-remove-load" data-id="${load.id}">✕</button>
        `;
        loadsContainer.appendChild(div);
    });

    document.querySelectorAll('.load-pos').forEach(el => el.addEventListener('input', handleLoadChange));
    document.querySelectorAll('.load-mag').forEach(el => el.addEventListener('input', handleLoadChange));
    document.querySelectorAll('.btn-remove-load').forEach(el => el.addEventListener('click', handleRemoveLoad));
}

function handleLoadChange(e) {
    const id = parseInt(e.target.getAttribute('data-id'));
    const isPos = e.target.classList.contains('load-pos');
    const val = parseFloat(e.target.value) || 0;

    const maxL = parseFloat(inputL.value) || 0;

    const load = loads.find(l => l.id === id);
    if (load) {
        if (isPos) {
            load.position = Math.min(Math.max(val, 0), maxL);
            if (val > maxL) e.target.value = maxL; 
        } else {
            load.magnitude = val;
        }
        updateAnalysis();
    }
}

function handleRemoveLoad(e) {
    const id = parseInt(e.target.getAttribute('data-id'));
    loads = loads.filter(l => l.id !== id);
    renderLoadsList();
    updateAnalysis();
}

btnAddLoad.addEventListener('click', () => {
    loads.push({ id: Date.now(), position: parseFloat(inputL.value) / 2, magnitude: 10, color: loadColors[nextColorIndex++ % loadColors.length] });
    renderLoadsList();
    updateAnalysis();
});

loadUnitSelect.addEventListener('change', (e) => {
    const newUnit = e.target.value;
    const oldMultiplier = unitMultipliers[currentUnit];
    const newMultiplier = unitMultipliers[newUnit];
    const conversionFactor = oldMultiplier / newMultiplier;

    loads.forEach(l => {
        l.magnitude = l.magnitude * conversionFactor;
    });
    
    currentUnit = newUnit;

    const forceLabel = currentUnit;
    const momentLabel = currentUnit === 'dyne' ? 'dyne-m' : currentUnit + 'm';

    document.querySelectorAll('.lbl-f-unit').forEach(el => el.innerText = forceLabel);
    document.querySelectorAll('.lbl-m-unit').forEach(el => el.innerText = momentLabel);

    sfdChart.options.plugins.title.text = `Shear Force (${forceLabel})`;
    bmdChart.options.plugins.title.text = `Bending Moment (${momentLabel})`;
    sfdChart.data.datasets[0].label = `Shear Force (${forceLabel})`;
    bmdChart.data.datasets[0].label = `Bending Moment (${momentLabel})`;

    renderLoadsList();
    updateAnalysis();
});

[inputL].forEach(el => {
    el.addEventListener('input', () => {
        const l = parseFloat(inputL.value) || 1;
        loads.forEach(load => {
            if (load.position > l) {
                load.position = l;
            }
        });
        renderLoadsList();
        updateAnalysis();
    });
});

function updateAnalysis() {
    solver.setProperties(inputL.value);
    solver.setLoads(loads, unitMultipliers[currentUnit]);

    const data = solver.generateData();

    resReactionForce.innerText = `${data.reactions.force.toFixed(2)}`;
    resReactionMoment.innerText = `${data.reactions.moment.toFixed(2)}`;

    criticalPointsBody.innerHTML = '';
    data.criticalPointsData.forEach(cp => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${cp.location}</td>
            <td>${cp.shear.toFixed(2)}</td>
            <td>${cp.moment.toFixed(2)}</td>
        `;
        criticalPointsBody.appendChild(tr);
    });

    sfdChart.data.datasets[0].data = data.xData.map((x, i) => ({ x: parseFloat(x.toFixed(4)), y: data.shearData[i] }));
    sfdChart.update();

    bmdChart.data.datasets[0].data = data.xData.map((x, i) => ({ x: parseFloat(x.toFixed(4)), y: data.momentData[i] }));
    bmdChart.update();

    update3DScene(data);
}

function update3DScene(data) {
    if (undeformedBeamMesh) beamGroup.remove(undeformedBeamMesh);
    if (deformedBeamMesh) beamGroup.remove(deformedBeamMesh);
    arrowHelpers.forEach(arrow => beamGroup.remove(arrow));
    arrowHelpers = [];
    axisHelpers.forEach(obj => beamGroup.remove(obj));
    axisHelpers = [];

    const L = solver.length;
    camera.position.set(L / 2, L * 0.3, L * 1.5);
    controls.target.set(L / 2, 0, 0);

    const profileSize = 0.5;
    const geom = new THREE.BoxGeometry(L, profileSize, profileSize);
    geom.translate(L / 2, 0, 0);
    undeformedBeamMesh = new THREE.Mesh(geom, undeformedMat);
    beamGroup.add(undeformedBeamMesh);

    let defScale = 1;
    if (data.maxValues.deflection > 0) {
        const maxVisualDeflection = Math.min(L * 0.2, 2.0);
        defScale = maxVisualDeflection / data.maxValues.deflection;
    }

    const points = [];
    for (let i = 0; i < data.xData.length; i++) {
        const x = data.xData[i];
        const y = -data.deflectionData[i] * defScale;
        points.push(new THREE.Vector3(x, y, 0));
    }
    const defGeom = new THREE.BufferGeometry().setFromPoints(points);
    deformedBeamMesh = new THREE.Line(defGeom, deformedLineMat);
    beamGroup.add(deformedBeamMesh);

    loads.forEach(load => {
        const isNegative = load.magnitude < 0;
        const dir = new THREE.Vector3(0, isNegative ? 1 : -1, 0);

        const resAtX = solver.solveAt(load.position);
        const yOffset = -(resAtX.deflection * 1000) * defScale;

        const length = Math.max(1, (Math.abs(load.magnitude) / 100) * 2);

        const surfaceY = yOffset + (isNegative ? -profileSize / 2 : profileSize / 2);
        const originY = isNegative ? surfaceY - length : surfaceY + length;
        const origin = new THREE.Vector3(load.position, originY, 0);

        const hex = load.color;

        const arrowHelper = new THREE.ArrowHelper(dir, origin, length, hex, 0.5, 0.5);
        beamGroup.add(arrowHelper);
        arrowHelpers.push(arrowHelper);
    });

    const axisY = -profileSize - 0.5;
    const axisMat = new THREE.LineBasicMaterial({ color: 0x94A3B8, opacity: 0.8, transparent: true });

    const axisGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, axisY, 0),
        new THREE.Vector3(L, axisY, 0)
    ]);
    const axisLine = new THREE.Line(axisGeom, axisMat);
    beamGroup.add(axisLine);
    axisHelpers.push(axisLine);

    for (let i = 0; i <= L; i++) {
        const tickGeom = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(i, axisY + 0.1, 0),
            new THREE.Vector3(i, axisY - 0.1, 0)
        ]);
        const tickLine = new THREE.Line(tickGeom, axisMat);
        beamGroup.add(tickLine);
        axisHelpers.push(tickLine);
    }
}
window.addEventListener('resize', () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
});

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}

renderLoadsList();
updateAnalysis();
animate();
