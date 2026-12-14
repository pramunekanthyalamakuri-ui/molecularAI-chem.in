/**
 * MolecularAI — Interactive 3D Ball-and-Stick Molecule Viewer
 * Renders chemically accurate 3D conformations on HTML5 Canvas with:
 * - Drag-to-rotate (mouse + touch), wheel & button zoom, reset view
 * - CPK atom coloring, shaded spheres, single/double/triple/ionic bonds
 * - Optional gentle auto-rotation (respecting prefers-reduced-motion)
 * - Automatic 2D OpenChemLib SVG fallback support
 */

(function (global) {
  "use strict";

  const ELEMENT_STYLES = {
    C: { color: "#5b6778", highlight: "#94a3b8", radius: 0.42, label: "C" },
    H: { color: "#cbd5e1", highlight: "#f8fafc", radius: 0.26, label: "H" },
    O: { color: "#e04f5f", highlight: "#fda4af", radius: 0.40, label: "O" },
    N: { color: "#3b82f6", highlight: "#93c5fd", radius: 0.41, label: "N" },
    S: { color: "#eab308", highlight: "#fef08a", radius: 0.48, label: "S" },
    Na: { color: "#a855f7", highlight: "#d8b4fe", radius: 0.52, label: "Na\u207A" },
    Cl: { color: "#22c55e", highlight: "#86efac", radius: 0.50, label: "Cl\u207B" },
  };

  function getElemStyle(el) {
    return ELEMENT_STYLES[el] || { color: "#38bdf8", highlight: "#bae6fd", radius: 0.40, label: el };
  }

  function addTetrahedralHydrogens(atoms, bonds, cIdx, dirX, dirY, dirZ, count) {
    // Normalize axis pointing away from parent bond
    const len = Math.hypot(dirX, dirY, dirZ) || 1;
    const ax = dirX / len;
    const ay = dirY / len;
    const az = dirZ / len;

    // Build orthonormal basis perpendicular to (ax, ay, az)
    const refX = Math.abs(ax) < 0.8 ? 1 : 0;
    const refY = Math.abs(ax) < 0.8 ? 0 : 1;
    let ux = ay * 0 - az * refY;
    let uy = az * refX - ax * 0;
    let uz = ax * refY - ay * refX;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen;
    uy /= uLen;
    uz /= uLen;

    const vx = ay * uz - az * uy;
    const vy = az * ux - ax * uz;
    const vz = ax * uy - ay * ux;

    const c = atoms[cIdx];
    const bondLen = 1.09;
    const cosT = Math.cos((70.5 * Math.PI) / 180);
    const sinT = Math.sin((70.5 * Math.PI) / 180);

    for (let i = 0; i < count; i++) {
      const phi = (i * 2 * Math.PI) / 3 + 0.35;
      const hx = c.x + bondLen * (ax * cosT + sinT * (Math.cos(phi) * ux + Math.sin(phi) * vx));
      const hy = c.y + bondLen * (ay * cosT + sinT * (Math.cos(phi) * uy + Math.sin(phi) * vy));
      const hz = c.z + bondLen * (az * cosT + sinT * (Math.cos(phi) * uz + Math.sin(phi) * vz));
      const hIdx = atoms.length;
      atoms.push({ el: "H", x: hx, y: hy, z: hz });
      bonds.push([cIdx, hIdx, 1]);
    }
  }

  function buildBenzeneCore() {
    const atoms = [];
    const bonds = [];
    const r = 1.39;
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      atoms.push({ el: "C", x: r * Math.cos(angle), y: r * Math.sin(angle), z: 0 });
    }
    for (let i = 0; i < 6; i++) {
      bonds.push([i, (i + 1) % 6, i % 2 === 0 ? 2 : 1]);
    }
    return { atoms, bonds };
  }

  function build3DModels() {
    const models = {};

    models.water = {
      atoms: [
        { el: "O", x: 0, y: 0.22, z: 0 },
        { el: "H", x: -0.76, y: -0.37, z: 0 },
        { el: "H", x: 0.76, y: -0.37, z: 0 },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
      ],
    };

    models.methane = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "H", x: 0.63, y: 0.63, z: 0.63 },
        { el: "H", x: -0.63, y: -0.63, z: 0.63 },
        { el: "H", x: -0.63, y: 0.63, z: -0.63 },
        { el: "H", x: 0.63, y: -0.63, z: -0.63 },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
        [0, 3, 1],
        [0, 4, 1],
      ],
    };

    models.ethane = (() => {
      const atoms = [
        { el: "C", x: -0.77, y: 0, z: 0 },
        { el: "C", x: 0.77, y: 0, z: 0 },
      ];
      const bonds = [[0, 1, 1]];
      addTetrahedralHydrogens(atoms, bonds, 0, -1, 0, 0, 3);
      addTetrahedralHydrogens(atoms, bonds, 1, 1, 0.2, 0.2, 3);
      return { atoms, bonds };
    })();

    models.ethene = {
      atoms: [
        { el: "C", x: -0.67, y: 0, z: 0 },
        { el: "C", x: 0.67, y: 0, z: 0 },
        { el: "H", x: -1.23, y: 0.93, z: 0 },
        { el: "H", x: -1.23, y: -0.93, z: 0 },
        { el: "H", x: 1.23, y: 0.93, z: 0 },
        { el: "H", x: 1.23, y: -0.93, z: 0 },
      ],
      bonds: [
        [0, 1, 2],
        [0, 2, 1],
        [0, 3, 1],
        [1, 4, 1],
        [1, 5, 1],
      ],
    };

    models.ethyne = {
      atoms: [
        { el: "H", x: -1.66, y: 0, z: 0 },
        { el: "C", x: -0.60, y: 0, z: 0 },
        { el: "C", x: 0.60, y: 0, z: 0 },
        { el: "H", x: 1.66, y: 0, z: 0 },
      ],
      bonds: [
        [0, 1, 1],
        [1, 2, 3],
        [2, 3, 1],
      ],
    };

    models.ammonia = {
      atoms: [
        { el: "N", x: 0, y: 0.26, z: 0 },
        { el: "H", x: 0.94, y: -0.14, z: 0 },
        { el: "H", x: -0.47, y: -0.14, z: 0.81 },
        { el: "H", x: -0.47, y: -0.14, z: -0.81 },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
        [0, 3, 1],
      ],
    };

    models["carbon-dioxide"] = {
      atoms: [
        { el: "O", x: -1.16, y: 0, z: 0 },
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "O", x: 1.16, y: 0, z: 0 },
      ],
      bonds: [
        [0, 1, 2],
        [1, 2, 2],
      ],
    };

    models["carbon-monoxide"] = {
      atoms: [
        { el: "C", x: -0.56, y: 0, z: 0 },
        { el: "O", x: 0.56, y: 0, z: 0 },
      ],
      bonds: [[0, 1, 3]],
    };

    models.oxygen = {
      atoms: [
        { el: "O", x: -0.60, y: 0, z: 0 },
        { el: "O", x: 0.60, y: 0, z: 0 },
      ],
      bonds: [[0, 1, 2]],
    };

    models.nitrogen = {
      atoms: [
        { el: "N", x: -0.55, y: 0, z: 0 },
        { el: "N", x: 0.55, y: 0, z: 0 },
      ],
      bonds: [[0, 1, 3]],
    };

    models.hydrogen = {
      atoms: [
        { el: "H", x: -0.37, y: 0, z: 0 },
        { el: "H", x: 0.37, y: 0, z: 0 },
      ],
      bonds: [[0, 1, 1]],
    };

    models.ozone = {
      atoms: [
        { el: "O", x: 0, y: 0.34, z: 0 },
        { el: "O", x: -1.08, y: -0.25, z: 0 },
        { el: "O", x: 1.08, y: -0.25, z: 0 },
      ],
      bonds: [
        [0, 1, 2],
        [0, 2, 1],
      ],
    };

    models["hydrogen-peroxide"] = {
      atoms: [
        { el: "O", x: -0.73, y: 0, z: 0 },
        { el: "O", x: 0.73, y: 0, z: 0 },
        { el: "H", x: -1.05, y: 0.85, z: 0.25 },
        { el: "H", x: 1.05, y: -0.52, z: 0.74 },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
        [1, 3, 1],
      ],
    };

    models.benzene = (() => {
      const { atoms, bonds } = buildBenzeneCore();
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        const hIdx = atoms.length;
        atoms.push({ el: "H", x: 2.48 * Math.cos(angle), y: 2.48 * Math.sin(angle), z: 0 });
        bonds.push([i, hIdx, 1]);
      }
      return { atoms, bonds };
    })();

    models.toluene = (() => {
      const { atoms, bonds } = buildBenzeneCore();
      const meIdx = atoms.length;
      atoms.push({ el: "C", x: 2.89, y: 0, z: 0 });
      bonds.push([0, meIdx, 1]);
      addTetrahedralHydrogens(atoms, bonds, meIdx, 1, 0, 0, 3);
      for (let i = 1; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        const hIdx = atoms.length;
        atoms.push({ el: "H", x: 2.48 * Math.cos(angle), y: 2.48 * Math.sin(angle), z: 0 });
        bonds.push([i, hIdx, 1]);
      }
      return { atoms, bonds };
    })();

    models.methanol = (() => {
      const atoms = [
        { el: "C", x: -0.66, y: -0.1, z: 0 },
        { el: "O", x: 0.74, y: 0.14, z: 0 },
        { el: "H", x: 1.18, y: -0.68, z: 0.22 },
      ];
      const bonds = [
        [0, 1, 1],
        [1, 2, 1],
      ];
      addTetrahedralHydrogens(atoms, bonds, 0, -1, -0.15, 0, 3);
      return { atoms, bonds };
    })();

    models.ethanol = (() => {
      const atoms = [
        { el: "C", x: -1.16, y: -0.25, z: 0 },
        { el: "C", x: 0.22, y: 0.39, z: 0 },
        { el: "O", x: 1.24, y: -0.61, z: 0 },
        { el: "H", x: 2.08, y: -0.16, z: 0.18 },
      ];
      const bonds = [
        [0, 1, 1],
        [1, 2, 1],
        [2, 3, 1],
      ];
      addTetrahedralHydrogens(atoms, bonds, 0, -1, -0.45, 0, 3);
      addTetrahedralHydrogens(atoms, bonds, 1, 0, 1, 0.2, 2);
      return { atoms, bonds };
    })();

    models["acetic-acid"] = (() => {
      const atoms = [
        { el: "C", x: -1.05, y: 0.05, z: 0 },
        { el: "C", x: 0.42, y: -0.05, z: 0 },
        { el: "O", x: 1.05, y: 1.02, z: 0 },
        { el: "O", x: 1.02, y: -1.25, z: 0 },
        { el: "H", x: 1.98, y: -1.18, z: 0 },
      ];
      const bonds = [
        [0, 1, 1],
        [1, 2, 2],
        [1, 3, 1],
        [3, 4, 1],
      ];
      addTetrahedralHydrogens(atoms, bonds, 0, -1, 0.1, 0, 3);
      return { atoms, bonds };
    })();

    models.formaldehyde = {
      atoms: [
        { el: "C", x: 0, y: -0.12, z: 0 },
        { el: "O", x: 0, y: 1.09, z: 0 },
        { el: "H", x: -0.94, y: -0.68, z: 0 },
        { el: "H", x: 0.94, y: -0.68, z: 0 },
      ],
      bonds: [
        [0, 1, 2],
        [0, 2, 1],
        [0, 3, 1],
      ],
    };

    models.acetone = (() => {
      const atoms = [
        { el: "C", x: 0, y: -0.1, z: 0 },
        { el: "O", x: 0, y: 1.12, z: 0 },
        { el: "C", x: -1.28, y: -0.84, z: 0 },
        { el: "C", x: 1.28, y: -0.84, z: 0 },
      ];
      const bonds = [
        [0, 1, 2],
        [0, 2, 1],
        [0, 3, 1],
      ];
      addTetrahedralHydrogens(atoms, bonds, 2, -1, -0.6, 0, 3);
      addTetrahedralHydrogens(atoms, bonds, 3, 1, -0.6, 0.1, 3);
      return { atoms, bonds };
    })();

    models.urea = {
      atoms: [
        { el: "C", x: 0, y: 0.02, z: 0 },
        { el: "O", x: 0, y: 1.24, z: 0 },
        { el: "N", x: -1.16, y: -0.66, z: 0 },
        { el: "N", x: 1.16, y: -0.66, z: 0 },
        { el: "H", x: -1.98, y: -0.12, z: 0.1 },
        { el: "H", x: -1.18, y: -1.65, z: -0.1 },
        { el: "H", x: 1.98, y: -0.12, z: -0.1 },
        { el: "H", x: 1.18, y: -1.65, z: 0.1 },
      ],
      bonds: [
        [0, 1, 2],
        [0, 2, 1],
        [0, 3, 1],
        [2, 4, 1],
        [2, 5, 1],
        [3, 6, 1],
        [3, 7, 1],
      ],
    };

    models["sodium-chloride"] = {
      atoms: [
        { el: "Na", x: -1.18, y: 0, z: 0 },
        { el: "Cl", x: 1.18, y: 0, z: 0 },
      ],
      bonds: [[0, 1, 0]], // 0 = dashed ionic interaction
    };

    models.aspirin = (() => {
      const { atoms, bonds } = buildBenzeneCore();
      // C1 (index 0) -> Carboxylic acid slightly twisted in z
      const cCarb = atoms.length;
      atoms.push({ el: "C", x: 2.86, y: 0.15, z: 0.25 });
      const o1 = atoms.length;
      atoms.push({ el: "O", x: 3.45, y: 1.22, z: 0.55 });
      const o2 = atoms.length;
      atoms.push({ el: "O", x: 3.55, y: -0.98, z: 0.12 });
      const hAcid = atoms.length;
      atoms.push({ el: "H", x: 4.46, y: -0.82, z: 0.25 });
      bonds.push([0, cCarb, 1], [cCarb, o1, 2], [cCarb, o2, 1], [o2, hAcid, 1]);

      // C2 (index 1) -> Ester group twisted out of ring plane
      const oEst = atoms.length;
      atoms.push({ el: "O", x: 1.38, y: 2.38, z: -0.32 });
      const cAc = atoms.length;
      atoms.push({ el: "C", x: 0.42, y: 3.22, z: -0.95 });
      const oAc = atoms.length;
      atoms.push({ el: "O", x: -0.62, y: 2.82, z: -1.42 });
      const cMe = atoms.length;
      atoms.push({ el: "C", x: 0.78, y: 4.66, z: -1.12 });
      bonds.push([1, oEst, 1], [oEst, cAc, 1], [cAc, oAc, 2], [cAc, cMe, 1]);
      addTetrahedralHydrogens(atoms, bonds, cMe, 0.25, 1, -0.15, 3);

      // Ring hydrogens at C3..C6 (indices 2..5)
      for (let i = 2; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        const hIdx = atoms.length;
        atoms.push({ el: "H", x: 2.48 * Math.cos(angle), y: 2.48 * Math.sin(angle), z: 0 });
        bonds.push([i, hIdx, 1]);
      }
      return { atoms, bonds };
    })();

    models.caffeine = (() => {
      // Planar purine core (6-ring fused with 5-ring) + 3 3D methyl groups
      const atoms = [
        { el: "N", x: -1.42, y: 1.05, z: 0 }, // 0: N1
        { el: "C", x: -0.12, y: 1.48, z: 0 }, // 1: C6 (=O)
        { el: "C", x: 0.92, y: 0.46, z: 0 }, // 2: C5
        { el: "C", x: 0.62, y: -0.91, z: 0 }, // 3: C4
        { el: "N", x: -0.66, y: -1.35, z: 0 }, // 4: N3
        { el: "C", x: -1.70, y: -0.32, z: 0 }, // 5: C2 (=O)
        { el: "N", x: 2.25, y: 0.62, z: 0 }, // 6: N7
        { el: "C", x: 2.75, y: -0.62, z: 0 }, // 7: C8
        { el: "N", x: 1.80, y: -1.56, z: 0 }, // 8: N9
        { el: "O", x: 0.14, y: 2.68, z: 0 }, // 9: O6
        { el: "O", x: -2.86, y: -0.68, z: 0 }, // 10: O2
        { el: "C", x: -2.48, y: 2.06, z: 0.05 }, // 11: Me at N1
        { el: "C", x: -0.95, y: -2.78, z: -0.05 }, // 12: Me at N3
        { el: "C", x: 3.04, y: 1.85, z: 0.05 }, // 13: Me at N7
      ];
      const bonds = [
        [0, 1, 1],
        [1, 2, 1],
        [2, 3, 2],
        [3, 4, 1],
        [4, 5, 1],
        [5, 0, 1],
        [2, 6, 1],
        [6, 7, 1],
        [7, 8, 2],
        [8, 3, 1],
        [1, 9, 2],
        [5, 10, 2],
        [0, 11, 1],
        [4, 12, 1],
        [6, 13, 1],
      ];
      const hC8 = atoms.length;
      atoms.push({ el: "H", x: 3.81, y: -0.85, z: 0 });
      bonds.push([7, hC8, 1]);
      addTetrahedralHydrogens(atoms, bonds, 11, -0.7, 0.7, 0.05, 3);
      addTetrahedralHydrogens(atoms, bonds, 12, -0.2, -1, -0.05, 3);
      addTetrahedralHydrogens(atoms, bonds, 13, 0.5, 0.85, 0.05, 3);
      return { atoms, bonds };
    })();

    models.glucose = (() => {
      // Beta-D-glucopyranose 3D chair conformation
      const atoms = [
        { el: "C", x: 1.38, y: 0.0, z: 0.24 }, // 0: C1
        { el: "C", x: 0.69, y: 1.24, z: -0.24 }, // 1: C2
        { el: "C", x: -0.69, y: 1.24, z: 0.24 }, // 2: C3
        { el: "C", x: -1.38, y: 0.0, z: -0.24 }, // 3: C4
        { el: "C", x: -0.69, y: -1.24, z: 0.24 }, // 4: C5
        { el: "O", x: 0.69, y: -1.24, z: -0.24 }, // 5: O5 (ring)
        { el: "O", x: 2.68, y: 0.0, z: -0.32 }, // 6: O1 (eq)
        { el: "O", x: 1.38, y: 2.42, z: 0.18 }, // 7: O2 (eq)
        { el: "O", x: -1.38, y: 2.42, z: -0.18 }, // 8: O3 (eq)
        { el: "O", x: -2.68, y: 0.0, z: 0.32 }, // 9: O4 (eq)
        { el: "C", x: -1.38, y: -2.52, z: -0.22 }, // 10: C6 (eq)
        { el: "O", x: -0.72, y: -3.68, z: 0.28 }, // 11: O6
      ];
      const bonds = [
        [0, 1, 1],
        [1, 2, 1],
        [2, 3, 1],
        [3, 4, 1],
        [4, 5, 1],
        [5, 0, 1],
        [0, 6, 1],
        [1, 7, 1],
        [2, 8, 1],
        [3, 9, 1],
        [4, 10, 1],
        [10, 11, 1],
      ];
      // Axial C-H and hydroxyl hydrogens for clean 3D silhouette
      const extraH = [
        [0, 1.38, 0.0, 1.32],
        [1, 0.69, 1.24, -1.32],
        [2, -0.69, 1.24, 1.32],
        [3, -1.38, 0.0, -1.32],
        [4, -0.69, -1.24, 1.32],
        [6, 3.22, 0.76, -0.05],
        [7, 2.25, 2.45, -0.22],
        [8, -2.25, 2.45, 0.22],
        [9, -3.22, -0.76, 0.05],
        [11, -1.16, -4.48, -0.02],
      ];
      extraH.forEach(([parent, x, y, z]) => {
        const idx = atoms.length;
        atoms.push({ el: "H", x, y, z });
        bonds.push([parent, idx, 1]);
      });
      return { atoms, bonds };
    })();

    return models;
  }

  const MODELS_3D = build3DModels();

  function centerGeometry(model) {
    if (!model || !model.atoms || model.atoms.length === 0) return null;
    let sx = 0,
      sy = 0,
      sz = 0;
    model.atoms.forEach((a) => {
      sx += a.x;
      sy += a.y;
      sz += a.z;
    });
    const n = model.atoms.length;
    const cx = sx / n;
    const cy = sy / n;
    const cz = sz / n;
    const centered = model.atoms.map((a) => ({
      el: a.el,
      x: a.x - cx,
      y: a.y - cy,
      z: a.z - cz,
    }));
    let maxR = 1;
    centered.forEach((a) => {
      const r = Math.hypot(a.x, a.y, a.z);
      if (r > maxR) maxR = r;
    });
    return {
      atoms: centered,
      bonds: model.bonds,
      boundingRadius: maxR + 0.6,
    };
  }

  function createViewer(canvasEl, options = {}) {
    if (!canvasEl) return null;

    const ctx = canvasEl.getContext("2d");
    const reducedMotion =
      global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const state = {
      model: null,
      rotX: 0.35,
      rotY: 0.45,
      zoom: 1,
      showLabels: options.showLabels !== false,
      autoRotate: Boolean(options.autoRotate) && !reducedMotion,
      dragging: false,
      lastX: 0,
      lastY: 0,
      rafId: null,
      destroyed: false,
    };

    function projectPoint(a, width, height) {
      // Rotate around Y then X
      const cosY = Math.cos(state.rotY);
      const sinY = Math.sin(state.rotY);
      const x1 = a.x * cosY + a.z * sinY;
      const z1 = -a.x * sinY + a.z * cosY;

      const cosX = Math.cos(state.rotX);
      const sinX = Math.sin(state.rotX);
      const y2 = a.y * cosX - z1 * sinX;
      const z2 = a.y * sinX + z1 * cosX;

      const baseScale = (Math.min(width, height) * 0.36) / (state.model.boundingRadius || 2);
      const fov = 14;
      const perspective = fov / (fov - z2);
      const scale = baseScale * state.zoom * perspective;

      return {
        sx: width / 2 + x1 * scale,
        sy: height / 2 - y2 * scale,
        z: z2,
        scale,
      };
    }

    function drawBond(p1, p2, order) {
      const dx = p2.sx - p1.sx;
      const dy = p2.sy - p1.sy;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;

      ctx.save();
      ctx.lineCap = "round";

      if (order === 0) {
        // Dashed ionic bond
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      } else {
        const offsets =
          order === 3 ? [-4.2, 0, 4.2] : order === 2 ? [-2.7, 2.7] : [0];
        const lineW = order === 1 ? 3.4 : order === 2 ? 2.4 : 2.0;

        offsets.forEach((off) => {
          const grad = ctx.createLinearGradient(p1.sx, p1.sy, p2.sx, p2.sy);
          grad.addColorStop(0, "#64748b");
          grad.addColorStop(0.5, "#94a3b8");
          grad.addColorStop(1, "#64748b");
          ctx.strokeStyle = grad;
          ctx.lineWidth = lineW;
          ctx.beginPath();
          ctx.moveTo(p1.sx + nx * off, p1.sy + ny * off);
          ctx.lineTo(p2.sx + nx * off, p2.sy + ny * off);
          ctx.stroke();
        });
      }
      ctx.restore();
    }

    function drawAtom(atom, proj) {
      const style = getElemStyle(atom.el);
      const radiusPx = Math.max(6, style.radius * proj.scale * 0.72);

      const grad = ctx.createRadialGradient(
        proj.sx - radiusPx * 0.32,
        proj.sy - radiusPx * 0.32,
        radiusPx * 0.12,
        proj.sx,
        proj.sy,
        radiusPx
      );
      grad.addColorStop(0, style.highlight);
      grad.addColorStop(0.65, style.color);
      grad.addColorStop(1, "#0b111a");

      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy, radiusPx, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.stroke();

      if (state.showLabels && (atom.el !== "H" || state.model.atoms.length <= 10)) {
        ctx.font = `600 ${Math.max(10, Math.round(radiusPx * 0.78))}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = atom.el === "H" || atom.el === "S" ? "#0b111a" : "#f8fafc";
        ctx.fillText(style.label, proj.sx, proj.sy + 0.5);
      }
    }

    function draw() {
      if (state.destroyed) return;
      const rect = canvasEl.getBoundingClientRect();
      const width = Math.max(240, rect.width || canvasEl.width || 400);
      const height = Math.max(200, rect.height || canvasEl.height || 300);
      const dpr = Math.min(2, global.devicePixelRatio || 1);

      if (canvasEl.width !== Math.round(width * dpr) || canvasEl.height !== Math.round(height * dpr)) {
        canvasEl.width = Math.round(width * dpr);
        canvasEl.height = Math.round(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (!state.model) return;

      const projected = state.model.atoms.map((a) => projectPoint(a, width, height));

      // Depth-sort atoms & bonds together using painter's algorithm
      const drawables = [];
      state.model.bonds.forEach(([i, j, order]) => {
        const p1 = projected[i];
        const p2 = projected[j];
        drawables.push({
          type: "bond",
          z: (p1.z + p2.z) / 2 - 0.05,
          p1,
          p2,
          order,
        });
      });

      state.model.atoms.forEach((atom, idx) => {
        drawables.push({
          type: "atom",
          z: projected[idx].z,
          atom,
          proj: projected[idx],
        });
      });

      drawables.sort((a, b) => a.z - b.z);
      drawables.forEach((item) => {
        if (item.type === "bond") {
          drawBond(item.p1, item.p2, item.order);
        } else {
          drawAtom(item.atom, item.proj);
        }
      });
    }

    function tick() {
      if (state.destroyed) return;
      if (state.autoRotate && !state.dragging && state.model) {
        state.rotY += 0.0065;
        draw();
      }
      if (state.autoRotate) {
        state.rafId = global.requestAnimationFrame(tick);
      } else {
        state.rafId = null;
      }
    }

    function ensureLoop() {
      if (state.autoRotate && !state.rafId && !state.destroyed) {
        state.rafId = global.requestAnimationFrame(tick);
      }
    }

    // Pointer drag & wheel events
    const onPointerDown = (e) => {
      state.dragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      if (canvasEl.setPointerCapture) {
        try {
          canvasEl.setPointerCapture(e.pointerId);
        } catch (_) {}
      }
    };

    const onPointerMove = (e) => {
      if (!state.dragging) return;
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.rotY += dx * 0.012;
      state.rotX += dy * 0.012;
      draw();
    };

    const onPointerUp = () => {
      state.dragging = false;
    };

    const onWheel = (e) => {
      if (!state.model) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      state.zoom = Math.max(0.5, Math.min(2.6, Number((state.zoom + delta).toFixed(2))));
      draw();
      if (typeof options.onZoomChange === "function") {
        options.onZoomChange(state.zoom);
      }
    };

    canvasEl.addEventListener("pointerdown", onPointerDown);
    canvasEl.addEventListener("pointermove", onPointerMove);
    canvasEl.addEventListener("pointerup", onPointerUp);
    canvasEl.addEventListener("pointercancel", onPointerUp);
    canvasEl.addEventListener("wheel", onWheel, { passive: false });

    const onResize = () => draw();
    global.addEventListener("resize", onResize);

    return {
      setMolecule: function (moleculeId) {
        const raw = moleculeId ? MODELS_3D[moleculeId] : null;
        state.model = raw ? centerGeometry(raw) : null;
        state.rotX = 0.35;
        state.rotY = 0.45;
        draw();
        ensureLoop();
      },
      hasModel: function (moleculeId) {
        return Boolean(moleculeId && MODELS_3D[moleculeId]);
      },
      setZoom: function (z) {
        state.zoom = Math.max(0.5, Math.min(2.6, z));
        draw();
        return state.zoom;
      },
      getZoom: function () {
        return state.zoom;
      },
      setShowLabels: function (flag) {
        state.showLabels = Boolean(flag);
        draw();
      },
      setAutoRotate: function (flag) {
        state.autoRotate = Boolean(flag) && !reducedMotion;
        if (state.autoRotate) {
          ensureLoop();
        }
      },
      resetView: function () {
        state.rotX = 0.35;
        state.rotY = 0.45;
        state.zoom = 1;
        draw();
        return state.zoom;
      },
      redraw: draw,
      destroy: function () {
        state.destroyed = true;
        if (state.rafId) global.cancelAnimationFrame(state.rafId);
        canvasEl.removeEventListener("pointerdown", onPointerDown);
        canvasEl.removeEventListener("pointermove", onPointerMove);
        canvasEl.removeEventListener("pointerup", onPointerUp);
        canvasEl.removeEventListener("pointercancel", onPointerUp);
        canvasEl.removeEventListener("wheel", onWheel);
        global.removeEventListener("resize", onResize);
      },
    };
  }

  global.MolecularViewer3D = {
    has3DModel: function (moleculeId) {
      return Boolean(moleculeId && MODELS_3D[moleculeId]);
    },
    createViewer,
  };
})(window);
