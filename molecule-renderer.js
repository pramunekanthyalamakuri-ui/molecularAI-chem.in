/**
 * MolecularAI — Chemistry Parser, Descriptor Engine & 2D Structure Renderer
 * Pipeline: SMILES Input -> OpenChemLib Parser -> Molecular Object
 *           -> 2D Coordinate Generation -> SVG Structure Rendering & Descriptors.
 * Clearly distinguishes Empty input, Invalid SMILES, Successfully parsed
 * molecular structure, Unsupported parsing, and Parser unavailable.
 */

(function (global) {
  "use strict";

  const OCL_ESM_PRIMARY = "https://cdn.jsdelivr.net/npm/openchemlib@9.26.0/dist/openchemlib.min.js";
  const OCL_ESM_FALLBACK = "https://cdn.jsdelivr.net/npm/openchemlib@9.26.0/+esm";
  let oclInstance = null;
  let loadPromise = null;

  const SUBSCRIPT_DIGITS = {
    "0": "\u2080",
    "1": "\u2081",
    "2": "\u2082",
    "3": "\u2083",
    "4": "\u2084",
    "5": "\u2085",
    "6": "\u2086",
    "7": "\u2087",
    "8": "\u2088",
    "9": "\u2089",
  };

  function formatSubscriptFormula(rawFormula) {
    if (!rawFormula || typeof rawFormula !== "string") return null;
    return rawFormula.replace(/([A-Za-z)\]])(\d+)/g, (_, prefix, digits) => {
      const sub = digits
        .split("")
        .map((d) => SUBSCRIPT_DIGITS[d] || d)
        .join("");
      return prefix + sub;
    });
  }

  function resolveGlobalOcl() {
    if (oclInstance && oclInstance.Molecule) {
      return oclInstance;
    }
    if (global.OCL && global.OCL.Molecule) {
      oclInstance = global.OCL;
      return oclInstance;
    }
    return null;
  }

  function extractOclNamespace(mod) {
    if (!mod) return null;
    if (mod.Molecule) return mod;
    if (mod.default && mod.default.Molecule) return mod.default;
    return null;
  }

  async function ensureParserAvailable() {
    const existing = resolveGlobalOcl();
    if (existing) {
      return existing;
    }

    if (!loadPromise) {
      loadPromise = import(OCL_ESM_PRIMARY)
        .then(extractOclNamespace)
        .catch(() => import(OCL_ESM_FALLBACK).then(extractOclNamespace).catch(() => null))
        .then((resolved) => {
          if (resolved && resolved.Molecule) {
            oclInstance = resolved;
            return oclInstance;
          }
          return null;
        });
    }

    return loadPromise;
  }

  function readNumericField(target, propName, getterName) {
    if (!target) return null;
    try {
      let val = undefined;
      if (typeof target[propName] === "number") {
        val = target[propName];
      } else if (getterName && typeof target[getterName] === "function") {
        val = target[getterName]();
      }
      return typeof val === "number" && Number.isFinite(val) ? val : null;
    } catch (_) {
      return null;
    }
  }

  function containsUnsupportedSyntax(trimmed) {
    // Reject SMARTS/query wildcards or reaction arrows not supported as a single discrete molecule
    if (trimmed.includes(">>") || trimmed.includes("*")) {
      return "Reaction SMILES, SMARTS wildcards (*), or polymer repeat queries are unsupported for single-molecule parsing.";
    }
    return null;
  }

  async function parseAndCalculate(rawSmiles, svgId, dimensions) {
    const trimmed = typeof rawSmiles === "string" ? rawSmiles.trim() : "";

    if (!trimmed) {
      return {
        ok: false,
        state: "empty",
        statusLabel: "Empty input",
        message: "No SMILES string was provided. Enter a SMILES code or select a predefined molecule.",
      };
    }

    const unsupportedReason = containsUnsupportedSyntax(trimmed);
    if (unsupportedReason) {
      return {
        ok: false,
        state: "unsupported",
        statusLabel: "Unsupported parsing",
        message: unsupportedReason,
      };
    }

    const OCL = await ensureParserAvailable();
    if (!OCL || !OCL.Molecule) {
      return {
        ok: false,
        state: "unavailable",
        statusLabel: "Parser unavailable",
        message:
          "Chemistry parsing library (OpenChemLib) could not be loaded in this environment. Check network access to validate SMILES and render 2D structures.",
      };
    }

    let molecule;
    try {
      molecule = OCL.Molecule.fromSmiles(trimmed);
    } catch (error) {
      const detail = error && error.message ? error.message : "Malformed SMILES syntax or invalid chemical valence.";
      return {
        ok: false,
        state: "invalid",
        statusLabel: "Invalid SMILES",
        message: `Invalid SMILES: ${detail}`,
      };
    }

    if (!molecule || typeof molecule.getAllAtoms !== "function") {
      return {
        ok: false,
        state: "invalid",
        statusLabel: "Invalid SMILES",
        message: "Parser returned an empty molecular graph.",
      };
    }

    const heavyAtomCount = molecule.getAllAtoms();
    if (heavyAtomCount <= 0) {
      return {
        ok: false,
        state: "invalid",
        statusLabel: "Invalid SMILES",
        message: "No valid atoms could be parsed from the entered SMILES string.",
      };
    }

    const bondCount = typeof molecule.getAllBonds === "function" ? molecule.getAllBonds() : null;

    let atomCount = heavyAtomCount;
    try {
      const copy = molecule.getCompactCopy();
      copy.addImplicitHydrogens();
      atomCount = copy.getAllAtoms();
    } catch (_) {
      atomCount = heavyAtomCount;
    }

    let ringCount = null;
    try {
      if (typeof molecule.ensureHelperArrays === "function" && OCL.Molecule.cHelperRings) {
        molecule.ensureHelperArrays(OCL.Molecule.cHelperRings);
      }
      if (typeof molecule.getRingSet === "function") {
        const ringSet = molecule.getRingSet();
        if (ringSet && typeof ringSet.getSize === "function") {
          ringCount = ringSet.getSize();
        }
      }
    } catch (_) {
      ringCount = null;
    }

    // 2D coordinate generation & SVG depiction
    const width = dimensions && dimensions.width ? dimensions.width : 520;
    const height = dimensions && dimensions.height ? dimensions.height : 340;
    const margin = dimensions && dimensions.margin ? dimensions.margin : 28;
    let svg = null;

    try {
      if (typeof molecule.inventCoordinates === "function") {
        molecule.inventCoordinates();
      }
      svg = molecule.toSVG(width, height, svgId || "molecular-structure-svg", {
        autoCrop: true,
        autoCropMargin: margin,
        suppressChiralText: true,
        factorTextSize: 1.0,
      });
    } catch (_) {
      svg = null;
    }

    if (!svg || typeof svg !== "string" || !svg.includes("<svg")) {
      return {
        ok: false,
        state: "unsupported",
        statusLabel: "Unsupported parsing",
        message:
          "The SMILES syntax parsed cleanly, but 2D coordinate generation or SVG rendering is unsupported for this input.",
      };
    }

    let asciiFormula = null;
    let formula = null;
    let molecularWeight = null;
    try {
      const mf =
        typeof molecule.getMolecularFormula === "function" ? molecule.getMolecularFormula() : null;
      if (mf) {
        asciiFormula = typeof mf.formula === "string" && mf.formula ? mf.formula : null;
        formula = formatSubscriptFormula(asciiFormula);
        molecularWeight = readNumericField(mf, "relativeWeight", "getRelativeWeight");
      }
    } catch (_) {
      asciiFormula = null;
      formula = null;
      molecularWeight = null;
    }

    let logP = null;
    let tpsa = null;
    let hbd = null;
    let hba = null;
    let rotatableBonds = null;
    let solubility = null;

    try {
      let props = null;
      if (typeof OCL.MoleculeProperties === "function") {
        props = new OCL.MoleculeProperties(molecule);
      } else if (typeof molecule.getProperties === "function") {
        props = molecule.getProperties();
      }
      logP = readNumericField(props, "logP", "getLogP");
      tpsa = readNumericField(props, "polarSurfaceArea", "getPolarSurfaceArea");
      hbd = readNumericField(props, "donorCount", "getDonorCount");
      hba = readNumericField(props, "acceptorCount", "getAcceptorCount");
      rotatableBonds = readNumericField(props, "rotatableBondCount", "getRotatableBondCount");
      solubility = readNumericField(props, "logS", "getLogS");
    } catch (_) {
      // Leave unsupported properties as null
    }

    return {
      ok: true,
      state: "generated",
      statusLabel: "Successfully parsed molecular structure",
      message: "SMILES validated by OpenChemLib, 2D coordinates generated, and chemical descriptors computed.",
      svg,
      formula,
      asciiFormula,
      atomCount,
      heavyAtomCount,
      bondCount,
      ringCount,
      properties: {
        molecularWeight,
        logP,
        tpsa,
        hbd,
        hba,
        rotatableBonds,
        solubility,
      },
    };
  }

  async function parseAndRenderSmiles(rawSmiles) {
    return parseAndCalculate(rawSmiles, "molecular-structure-svg", {
      width: 520,
      height: 340,
      margin: 28,
    });
  }

  global.MolecularRenderer = {
    isAvailable: function () {
      return Boolean(resolveGlobalOcl());
    },
    ensureParserAvailable,
    parseAndRenderSmiles,
    parseAndCalculate,
    formatSubscriptFormula,
  };
})(window);
