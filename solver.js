export class BeamSolver {
    constructor() {
        this.length = 10;
        this.E = 200 * 1e9;
        this.I = 100 * 1e-6;
        this.loads = [];
        this.numPoints = 100;
    }

    setProperties(L, E_GPa, I_micro) {
        this.length = parseFloat(L);
        this.E = parseFloat(E_GPa) * 1e9;
        this.I = parseFloat(I_micro) * 1e-6;
    }

    setLoads(loadArray) {
        this.loads = loadArray.map(l => ({
            position: parseFloat(l.position),
            magnitude: parseFloat(l.magnitude) * 1000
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

        for (const x of sortedPoints) {
            const res = this.solveAt(x);
            xData.push(x);

            const d_mm = res.deflection * 1000;
            deflectionData.push(d_mm);

            const v_kN = res.shear / 1000;
            shearData.push(v_kN);

            const m_kNm = res.moment / 1000;
            momentData.push(m_kNm);

            if (Math.abs(d_mm) > Math.abs(maxDeflection)) maxDeflection = Math.abs(d_mm);
            if (Math.abs(v_kN) > Math.abs(maxShear)) maxShear = Math.abs(v_kN);
            if (Math.abs(m_kNm) > Math.abs(maxMoment)) maxMoment = Math.abs(m_kNm);
        }

        return {
            xData,
            deflectionData,
            shearData,
            momentData,
            maxValues: {
                deflection: maxDeflection,
                shear: maxShear,
                moment: maxMoment
            }
        };
    }
}
