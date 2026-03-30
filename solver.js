export class BeamSolver {
    constructor() {
        this.length = 10;
        this.E = 200 * 1e9;
        this.I = 100 * 1e-6;
        this.loads = [];
        this.numPoints = 100;
    }

    setProperties(L) {
        this.length = parseFloat(L);
        this.E = 200 * 1e9;
        this.I = 100 * 1e-6;
    }

    setLoads(loadArray, unitMultiplier = 1000) {
        this.unitMultiplier = unitMultiplier;
        this.loads = loadArray.map(l => ({
            position: parseFloat(l.position),
            magnitude: parseFloat(l.magnitude) * this.unitMultiplier
        }));
    }

    solveAt(x) {
        let deflection = 0;
        let shear = 0;
        let moment = 0;

        const EI = this.E * this.I;

        for (const load of this.loads) {
            const P = load.magnitude;
            const a = load.position;

            if (x <= a) {
                deflection += (P * Math.pow(x, 2) / (6 * EI)) * (3 * a - x);
            } else {
                deflection += (P * Math.pow(a, 2) / (6 * EI)) * (3 * x - a);
            }

            if (x < a) {
                shear += P;
            } else if (x === a) {
                shear += 0;
            } else {
                shear += 0;
            }

            if (x <= a) {
                moment += -P * (a - x);
            } else {
                moment += 0;
            }
        }

        return { x, deflection, shear, moment };
    }

    generateData() {
        const xData = [];
        const deflectionData = [];
        const shearData = [];
        const momentData = [];

        const loadPoints = this.loads.map(l => l.position).filter(p => p >= 0 && p <= this.length);
        const criticalPoints = [0, this.length, ...loadPoints].sort((a, b) => a - b);

        const step = this.length / this.numPoints;
        let pointsToEval = new Set();
        for (let i = 0; i <= this.numPoints; i++) pointsToEval.add(i * step);
        for (const cp of criticalPoints) {
            pointsToEval.add(cp - 0.0001);
            pointsToEval.add(cp);
            pointsToEval.add(cp + 0.0001);
        }

        const sortedPoints = Array.from(pointsToEval).filter(p => p >= 0 && p <= this.length).sort((a, b) => a - b);

        let maxDeflection = 0;
        let maxShear = 0;
        let maxMoment = 0;

        const um = this.unitMultiplier || 1000;

        for (const x of sortedPoints) {
            const res = this.solveAt(x);
            xData.push(x);

            const d_mm = res.deflection * 1000;
            deflectionData.push(d_mm);

            const v_val = res.shear / um;
            shearData.push(v_val);

            const m_val = res.moment / um;
            momentData.push(m_val);

            if (Math.abs(d_mm) > Math.abs(maxDeflection)) maxDeflection = Math.abs(d_mm);
            if (Math.abs(v_val) > Math.abs(maxShear)) maxShear = Math.abs(v_val);
            if (Math.abs(m_val) > Math.abs(maxMoment)) maxMoment = Math.abs(m_val);
        }

        let reactionForce = 0;
        let reactionMoment = 0;
        for (const load of this.loads) {
            reactionForce += load.magnitude;
            reactionMoment += load.magnitude * load.position;
        }

        let criticalPointsData = [];
        
        let res0 = this.solveAt(0);
        criticalPointsData.push({ location: 'Fixed End (x=0)', x: 0, shear: res0.shear / um, moment: res0.moment / um });

        let loadedPositions = new Set(this.loads.map(l => l.position));
        let sortedLoads = Array.from(loadedPositions).filter(p => p > 0 && p < this.length).sort((a, b) => a - b);
        
        for (const pos of sortedLoads) {
            let resBefore = this.solveAt(pos - 0.0001);
            criticalPointsData.push({ location: `Left of x=${pos.toFixed(2)}m`, x: pos, shear: resBefore.shear / um, moment: resBefore.moment / um });
            
            let resAfter = this.solveAt(pos + 0.0001);
            criticalPointsData.push({ location: `Right of x=${pos.toFixed(2)}m`, x: pos, shear: resAfter.shear / um, moment: resAfter.moment / um });
        }
        
        let resL = this.solveAt(this.length);
        let labelL = loadedPositions.has(this.length) ? `Tip with Load (x=${this.length.toFixed(2)}m)` : `Free End (x=${this.length.toFixed(2)}m)`;
        criticalPointsData.push({ location: labelL, x: this.length, shear: resL.shear / um, moment: resL.moment / um });

        return {
            xData,
            deflectionData,
            shearData,
            momentData,
            maxValues: {
                deflection: maxDeflection,
                shear: maxShear,
                moment: maxMoment
            },
            reactions: {
                force: reactionForce / um,
                moment: reactionMoment / um
            },
            criticalPointsData
        };
    }
}
