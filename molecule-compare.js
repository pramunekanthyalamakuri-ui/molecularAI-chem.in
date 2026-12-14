/**
 * MolecularAI — Phase 7 Molecule Comparison Tool
 * Independent state for Molecule A and Molecule B, swap A <-> B, clear comparison,
 * real parsing/descriptor calculation via MolecularRenderer.parseAndCalculate,
 * unit-separated difference charts, and factual numeric summary.
 */

(function () {
  "use strict";

  const MAX_SMILES_LENGTH = 500;

  const EXAMPLE_MOLECULES =
    window.MolecularLibraryData && Array.isArray(window.MolecularLibraryData.MOLECULE_LIBRARY)
      ? window.MolecularLibraryData.MOLECULE_LIBRARY.map((m) => ({
          key: m.id,
          name: m.name,
          formula: m.formula,
          smiles: m.smiles,
          boilingPointC: m.boilingPointC,
          meltingPointC: m.meltingPointC,
        }))
      : [
          { key: "water", name: "Water", formula: "H\u2082O", smiles: "O" },
          { key: "methane", name: "Methane", formula: "CH\u2084", smiles: "C" },
          { key: "ethanol", name: "Ethanol", formula: "C\u2082H\u2085OH", smiles: "CCO" },
          { key: "acetic-acid", name: "Acetic acid", formula: "CH\u2083COOH", smiles: "CC(=O)O" },
          {
            key: "caffeine",
            name: "Caffeine",
            formula: "C\u2088H\u2081\u2080N\u2084O\u2082",
            smiles: "CN1C=NC2=C1C(=O)N(C)C(=O)N2C",
          },
        ];

  const EXAMPLE_MAP = new Map(EXAMPLE_MOLECULES.map((item) => [item.key, item]));

  const COMPARE_PROPERTIES = [
    { key: "molecularWeight", label: "Molecular Weight", unit: "g/mol", decimals: 2 },
    { key: "logP", label: "LogP", unit: "Dimensionless", decimals: 2, signed: true },
    { key: "tpsa", label: "TPSA", unit: "\u00C5\u00B2", decimals: 2 },
    { key: "hbd", label: "Hydrogen Bond Donors", unit: "Count", decimals: 0 },
    { key: "hba", label: "Hydrogen Bond Acceptors", unit: "Count", decimals: 0 },
    { key: "rotatableBonds", label: "Rotatable Bonds", unit: "Count", decimals: 0 },
    { key: "boilingPointC", label: "Boiling Point (Ref.)", unit: "\u00B0C", decimals: 1, signed: true },
    { key: "meltingPointC", label: "Melting Point (Ref.)", unit: "\u00B0C", decimals: 1, signed: true },
    { key: "solubility", label: "Solubility (logS)", unit: "log(mol/L)", decimals: 2, signed: true },
  ];

  function createEmptySide() {
    return {
      selectedKey: "",
      libraryMolecule: null,
      smiles: "",
      status: "empty", // "empty" | "waiting" | "parsing" | "generated" | "invalid" | "unsupported" | "unavailable"
      statusMessage: "",
      parsedFormula: null,
      svg: null,
      properties: null,
    };
  }

  const state = {
    a: createEmptySide(),
    b: createEmptySide(),
    isComparing: false,
    validation: null,
    comparisonReady: false,
  };

  function getSideDisplayName(side) {
    const trimmed = side.smiles.trim();
    if (!trimmed) return "None entered";
    const ex = side.selectedKey ? EXAMPLE_MAP.get(side.selectedKey) : null;
    if (ex && trimmed === ex.smiles) {
      return `${ex.name} (${side.parsedFormula || ex.formula})`;
    }
    if (side.libraryMolecule && trimmed === side.libraryMolecule.smiles) {
      return `${side.libraryMolecule.name} (${side.parsedFormula || side.libraryMolecule.formula})`;
    }
    return side.parsedFormula ? `Custom Molecule (${side.parsedFormula})` : "Custom Molecule";
  }

  function getShortName(side, fallbackLabel) {
    const trimmed = side.smiles.trim();
    if (!trimmed) return fallbackLabel;
    const ex = side.selectedKey ? EXAMPLE_MAP.get(side.selectedKey) : null;
    if (ex && trimmed === ex.smiles) {
      return ex.name;
    }
    if (side.libraryMolecule && trimmed === side.libraryMolecule.smiles) {
      return side.libraryMolecule.name;
    }
    return fallbackLabel;
  }

  function formatStatusText(status) {
    switch (status) {
      case "empty":
        return "Empty input";
      case "waiting":
        return "Ready to parse SMILES";
      case "parsing":
        return "Parsing SMILES...";
      case "generated":
        return "Successfully parsed molecular structure";
      case "invalid":
        return "Invalid SMILES";
      case "unsupported":
        return "Unsupported parsing";
      case "unavailable":
        return "Parser unavailable";
      default:
        return "Empty input";
    }
  }

  function formatNum(value, decimals) {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    return decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);
  }

  function formatDiff(valA, valB, decimals, unit) {
    if (
      typeof valA !== "number" ||
      !Number.isFinite(valA) ||
      typeof valB !== "number" ||
      !Number.isFinite(valB)
    ) {
      return "Unavailable";
    }
    const diff = valB - valA;
    const rounded = decimals === 0 ? Math.round(diff) : Number(diff.toFixed(decimals));
    const sign = rounded > 0 ? "+" : "";
    const formatted = decimals === 0 ? String(rounded) : rounded.toFixed(decimals);
    return `${sign}${formatted} ${unit}`;
  }

  function initMoleculeComparison() {
    const elements = {
      a: {
        name: document.getElementById("compare-name-a"),
        select: document.getElementById("compare-select-a"),
        smiles: document.getElementById("compare-smiles-a"),
        generateBtn: document.getElementById("compare-gen-a"),
        preview: document.getElementById("compare-preview-a"),
        status: document.getElementById("compare-status-a"),
      },
      b: {
        name: document.getElementById("compare-name-b"),
        select: document.getElementById("compare-select-b"),
        smiles: document.getElementById("compare-smiles-b"),
        generateBtn: document.getElementById("compare-gen-b"),
        preview: document.getElementById("compare-preview-b"),
        status: document.getElementById("compare-status-b"),
      },
    };

    const swapBtn = document.getElementById("compare-swap-btn");
    const compareBtn = document.getElementById("compare-run-btn");
    const clearBtn = document.getElementById("compare-clear-btn");
    const validationBox = document.getElementById("compare-validation-box");
    const resultsSection = document.getElementById("compare-results-section");
    const tableBody = document.getElementById("compare-table-tbody");
    const chartsContainer = document.getElementById("compare-charts-container");
    const summaryContainer = document.getElementById("compare-summary-container");

    if (!elements.a.smiles || !elements.b.smiles || !compareBtn) {
      return;
    }

    // Populate example selectors
    ["a", "b"].forEach((sideKey) => {
      const selectEl = elements[sideKey].select;
      EXAMPLE_MOLECULES.forEach((mol) => {
        const opt = document.createElement("option");
        opt.value = mol.key;
        opt.textContent = `${mol.name} (${mol.formula}) \u2014 ${mol.smiles}`;
        selectEl.appendChild(opt);
      });
    });

    function renderSide(sideKey) {
      const side = state[sideKey];
      const dom = elements[sideKey];

      dom.select.value = side.selectedKey;
      if (dom.smiles.value !== side.smiles) {
        dom.smiles.value = side.smiles;
      }

      const displayName = getSideDisplayName(side);
      dom.name.textContent = displayName;
      dom.name.className = side.smiles.trim() ? "details-value" : "details-value details-value--muted";

      dom.status.textContent = formatStatusText(side.status);
      dom.status.className = "viewer-status-pill";
      if (side.status === "generated") {
        dom.status.classList.add("viewer-status-pill--success");
      } else if (side.status === "invalid" || side.status === "unavailable") {
        dom.status.classList.add("viewer-status-pill--error");
      } else if (side.status === "unsupported") {
        dom.status.classList.add("viewer-status-pill--warning");
      }

      dom.smiles.classList.toggle("is-error", side.status === "invalid" || side.status === "unsupported");

      if (side.status === "generated" && side.svg) {
        dom.preview.innerHTML = side.svg;
      } else if (side.status === "invalid") {
        dom.preview.innerHTML = `<span class="selected-mol-preview-empty compare-error-text"></span>`;
        dom.preview.querySelector("span").textContent =
          side.statusMessage || "Invalid SMILES string.";
      } else if (side.status === "unsupported") {
        dom.preview.innerHTML = `<span class="selected-mol-preview-empty compare-error-text"></span>`;
        dom.preview.querySelector("span").textContent =
          side.statusMessage || "Unsupported SMILES representation.";
      } else if (side.status === "unavailable") {
        dom.preview.innerHTML = `<span class="selected-mol-preview-empty compare-error-text"></span>`;
        dom.preview.querySelector("span").textContent =
          side.statusMessage || "Chemistry parser unavailable.";
      } else if (side.status === "parsing") {
        dom.preview.innerHTML =
          '<span class="selected-mol-preview-empty">Parsing SMILES and rendering 2D structure...</span>';
      } else if (side.status === "waiting") {
        dom.preview.innerHTML =
          '<span class="selected-mol-preview-empty">Click Generate Structure or Compare Molecules to render.</span>';
      } else {
        dom.preview.innerHTML =
          '<span class="selected-mol-preview-empty">No molecule entered.</span>';
      }
    }

    function renderValidation() {
      if (!validationBox) return;

      if (!state.validation) {
        validationBox.className = "validation-box";
        validationBox.innerHTML = `
          <div class="validation-badges">
            <span class="state-badge state-badge--pending">Ready to compare</span>
          </div>
          <p class="validation-message">
            Enter or select both Molecule A and Molecule B, then click <strong>Compare Molecules</strong>.
          </p>
        `;
        return;
      }

      const { type, badge, message } = state.validation;
      if (type === "error") {
        validationBox.className = "validation-box validation-box--empty";
        validationBox.innerHTML = `
          <div class="validation-badges"><span class="state-badge state-badge--error"></span></div>
          <p class="validation-message"></p>
        `;
      } else {
        validationBox.className = "validation-box validation-box--received";
        validationBox.innerHTML = `
          <div class="validation-badges"><span class="state-badge state-badge--received"></span></div>
          <p class="validation-message"></p>
        `;
      }

      validationBox.querySelector(".state-badge").textContent = badge;
      validationBox.querySelector(".validation-message").textContent = message;
    }

    function renderComparisonTable(propsA, propsB, nameA, nameB) {
      const colAHead = document.getElementById("compare-col-a");
      const colBHead = document.getElementById("compare-col-b");
      if (colAHead) colAHead.textContent = nameA;
      if (colBHead) colBHead.textContent = nameB;

      tableBody.innerHTML = COMPARE_PROPERTIES.map((prop) => {
        const valA = propsA ? propsA[prop.key] : null;
        const valB = propsB ? propsB[prop.key] : null;
        const fmtA = formatNum(valA, prop.decimals);
        const fmtB = formatNum(valB, prop.decimals);
        const dispA = fmtA !== null ? `${fmtA} ${prop.unit}` : "Unavailable";
        const dispB = fmtB !== null ? `${fmtB} ${prop.unit}` : "Unavailable";
        const diff = formatDiff(valA, valB, prop.decimals, prop.unit);

        return `
          <tr>
            <td><strong>${prop.label}</strong></td>
            <td><span class="${fmtA !== null ? "dash-num-value" : "results-value-placeholder"}">${dispA}</span></td>
            <td><span class="${fmtB !== null ? "dash-num-value" : "results-value-placeholder"}">${dispB}</span></td>
            <td><span class="${diff !== "Unavailable" ? "dash-num-value" : "results-value-placeholder"}">${diff}</span></td>
          </tr>
        `;
      }).join("");
    }

    function renderDifferenceCharts(propsA, propsB, nameA, nameB) {
      if (!propsA || !propsB) {
        chartsContainer.innerHTML = `
          <div class="results-empty">
            Comparison charts will appear when calculated property values are available.
          </div>
        `;
        return;
      }

      // Group properties strictly by compatible unit
      const unitGroups = new Map();
      COMPARE_PROPERTIES.forEach((prop) => {
        const valA = propsA[prop.key];
        const valB = propsB[prop.key];
        if (
          typeof valA === "number" &&
          Number.isFinite(valA) &&
          typeof valB === "number" &&
          Number.isFinite(valB)
        ) {
          if (!unitGroups.has(prop.unit)) {
            unitGroups.set(prop.unit, []);
          }
          unitGroups.get(prop.unit).push({
            label: prop.label,
            unit: prop.unit,
            decimals: prop.decimals,
            signed: Boolean(prop.signed),
            valA,
            valB,
          });
        }
      });

      if (unitGroups.size === 0) {
        chartsContainer.innerHTML = `
          <div class="results-empty">
            Comparison charts will appear when calculated property values are available.
          </div>
        `;
        return;
      }

      let html = `
        <div class="compare-legend">
          <span class="compare-legend-item"><span class="compare-swatch compare-swatch--a"></span>${nameA}</span>
          <span class="compare-legend-item"><span class="compare-swatch compare-swatch--b"></span>${nameB}</span>
        </div>
        <div class="dash-charts-stack">
      `;

      unitGroups.forEach((items, unit) => {
        const hasNegative = items.some((i) => i.valA < 0 || i.valB < 0);
        const maxAbs = Math.max(
          ...items.flatMap((i) => [Math.abs(i.valA), Math.abs(i.valB)]),
          1
        );

        const rowsHtml = items
          .map((item) => {
            const fmtA = formatNum(item.valA, item.decimals);
            const fmtB = formatNum(item.valB, item.decimals);

            if (hasNegative) {
              // Bidirectional centered-zero scale for signed quantities like LogP / logS
              const renderSignedTrack = (val, cls) => {
                const halfPct = Math.min(50, (Math.abs(val) / maxAbs) * 50);
                const leftPct = val >= 0 ? 50 : 50 - halfPct;
                return `
                  <div class="compare-signed-track" aria-hidden="true">
                    <span class="compare-zero-line"></span>
                    <div class="compare-signed-fill ${cls}" style="left: ${leftPct.toFixed(1)}%; width: ${halfPct.toFixed(1)}%;"></div>
                  </div>
                `;
              };

              return `
                <div class="compare-chart-item">
                  <div class="compare-chart-item-head">
                    <span class="dash-bar-label">${item.label}</span>
                    <span class="dash-bar-val">${nameA}: ${fmtA} ${unit} &middot; ${nameB}: ${fmtB} ${unit}</span>
                  </div>
                  <div class="compare-pair-tracks">
                    ${renderSignedTrack(item.valA, "compare-fill--a")}
                    ${renderSignedTrack(item.valB, "compare-fill--b")}
                  </div>
                </div>
              `;
            }

            const pctA = Math.max(2, Math.min(100, (item.valA / maxAbs) * 100));
            const pctB = Math.max(2, Math.min(100, (item.valB / maxAbs) * 100));

            return `
              <div class="compare-chart-item">
                <div class="compare-chart-item-head">
                  <span class="dash-bar-label">${item.label}</span>
                  <span class="dash-bar-val">${nameA}: ${fmtA} ${unit} &middot; ${nameB}: ${fmtB} ${unit}</span>
                </div>
                <div class="compare-pair-tracks">
                  <div class="dash-bar-track" aria-hidden="true">
                    <div class="dash-bar-fill compare-fill--a" style="width: ${pctA.toFixed(1)}%;"></div>
                  </div>
                  <div class="dash-bar-track" aria-hidden="true">
                    <div class="dash-bar-fill compare-fill--b" style="width: ${pctB.toFixed(1)}%;"></div>
                  </div>
                </div>
              </div>
            `;
          })
          .join("");

        html += `
          <div class="dash-chart-group">
            <span class="dash-chart-unit-label">Scale: ${unit}${hasNegative ? " (centered zero)" : ""}</span>
            ${rowsHtml}
          </div>
        `;
      });

      html += "</div>";
      chartsContainer.innerHTML = html;
    }

    function renderComparisonSummary(propsA, propsB, nameA, nameB) {
      if (!propsA || !propsB) {
        summaryContainer.innerHTML = `
          <p class="dash-empty-note">
            Comparison summaries will be generated when the molecular calculation engine is connected.
          </p>
        `;
        return;
      }

      const observations = [];
      COMPARE_PROPERTIES.forEach((prop) => {
        const valA = propsA[prop.key];
        const valB = propsB[prop.key];
        if (
          typeof valA !== "number" ||
          !Number.isFinite(valA) ||
          typeof valB !== "number" ||
          !Number.isFinite(valB)
        ) {
          return;
        }
        const fmtA = formatNum(valA, prop.decimals);
        const fmtB = formatNum(valB, prop.decimals);

        if (Math.abs(valA - valB) < 1e-6) {
          observations.push(
            `${nameA} and ${nameB} have equal ${prop.label} (${fmtA} ${prop.unit}).`
          );
        } else if (valA > valB) {
          observations.push(
            `${nameA} has a higher ${prop.label} (${fmtA} ${prop.unit}) than ${nameB} (${fmtB} ${prop.unit}).`
          );
        } else {
          observations.push(
            `${nameB} has a higher ${prop.label} (${fmtB} ${prop.unit}) than ${nameA} (${fmtA} ${prop.unit}).`
          );
        }
      });

      if (observations.length === 0) {
        summaryContainer.innerHTML = `
          <p class="dash-empty-note">
            Comparison summaries will be generated when the molecular calculation engine is connected.
          </p>
        `;
        return;
      }

      summaryContainer.innerHTML = `
        <ul class="dash-notes-list">
          ${observations.map((line) => `<li>${line}</li>`).join("")}
        </ul>
      `;
    }

    function renderComparisonResults() {
      if (!resultsSection) return;
      resultsSection.hidden = !state.comparisonReady;

      if (!state.comparisonReady) {
        return;
      }

      const nameA = getShortName(state.a, "Molecule A");
      const nameB = getShortName(state.b, "Molecule B");
      const displayLabelA = nameA === "Molecule A" ? "Molecule A (Custom)" : `Molecule A: ${nameA}`;
      const displayLabelB = nameB === "Molecule B" ? "Molecule B (Custom)" : `Molecule B: ${nameB}`;

      renderComparisonTable(state.a.properties, state.b.properties, displayLabelA, displayLabelB);
      renderDifferenceCharts(state.a.properties, state.b.properties, displayLabelA, displayLabelB);
      renderComparisonSummary(state.a.properties, state.b.properties, displayLabelA, displayLabelB);
    }

    function syncSlotsToStorage() {
      if (!window.MolecularLibraryData || typeof window.MolecularLibraryData.writeCompareSlots !== "function") {
        return;
      }
      const serialize = (side, fallback) => {
        const trimmed = side.smiles.trim();
        if (!trimmed) return null;
        return {
          id: side.selectedKey || (side.libraryMolecule ? side.libraryMolecule.id : ""),
          name: getShortName(side, fallback),
          formula: side.libraryMolecule ? side.libraryMolecule.formula : "",
          smiles: trimmed,
        };
      };
      window.MolecularLibraryData.writeCompareSlots({
        a: serialize(state.a, "Custom Molecule"),
        b: serialize(state.b, "Custom Molecule"),
      });
    }

    function renderAll() {
      renderSide("a");
      renderSide("b");
      renderValidation();
      renderComparisonResults();
      compareBtn.disabled = state.isComparing;
      compareBtn.textContent = state.isComparing ? "Comparing..." : "Compare Molecules";
      syncSlotsToStorage();
    }

    async function processSide(sideKey) {
      const side = state[sideKey];
      const trimmed = side.smiles.trim();
      const label = sideKey === "a" ? "Molecule A" : "Molecule B";

      if (!trimmed) {
        side.status = "empty";
        side.statusMessage = `Please enter a SMILES string for ${label}.`;
        side.svg = null;
        side.properties = null;
        return { ok: false, reason: "empty" };
      }

      if (trimmed.length > MAX_SMILES_LENGTH) {
        side.status = "invalid";
        side.statusMessage = `${label} exceeds the ${MAX_SMILES_LENGTH}-character limit.`;
        side.svg = null;
        side.properties = null;
        return { ok: false, reason: "too-long" };
      }

      if (!window.MolecularRenderer || typeof window.MolecularRenderer.parseAndCalculate !== "function") {
        side.status = "unavailable";
        side.statusMessage = "Chemistry parser is not available in this environment.";
        side.svg = null;
        side.properties = null;
        return { ok: false, reason: "unavailable" };
      }

      side.status = "parsing";
      renderSide(sideKey);

      const res = await window.MolecularRenderer.parseAndCalculate(trimmed, `compare-svg-${sideKey}`);

      if (res.ok) {
        const known =
          (side.selectedKey && EXAMPLE_MAP.get(side.selectedKey)) ||
          (window.MolecularLibraryData &&
          typeof window.MolecularLibraryData.getBySmiles === "function"
            ? window.MolecularLibraryData.getBySmiles(trimmed)
            : null);

        side.status = "generated";
        side.statusMessage = "";
        side.parsedFormula = res.formula || null;
        side.svg = res.svg;
        side.properties = {
          ...res.properties,
          boilingPointC: known && typeof known.boilingPointC === "number" ? known.boilingPointC : null,
          meltingPointC: known && typeof known.meltingPointC === "number" ? known.meltingPointC : null,
        };
        return { ok: true };
      }

      side.status =
        res.state === "unavailable"
          ? "unavailable"
          : res.state === "unsupported"
            ? "unsupported"
            : "invalid";
      side.statusMessage = res.message;
      side.parsedFormula = null;
      side.svg = null;
      side.properties = null;
      return { ok: false, reason: side.status };
    }

    // Bind input & dropdown events for Molecule A and Molecule B
    ["a", "b"].forEach((sideKey) => {
      const dom = elements[sideKey];

      dom.select.addEventListener("change", () => {
        const key = dom.select.value;
        state[sideKey].selectedKey = key;
        if (key && EXAMPLE_MAP.has(key)) {
          state[sideKey].smiles = EXAMPLE_MAP.get(key).smiles;
          state[sideKey].status = "waiting";
        } else {
          state[sideKey].status = state[sideKey].smiles.trim() ? "waiting" : "empty";
        }
        state[sideKey].statusMessage = "";
        state[sideKey].svg = null;
        state[sideKey].properties = null;
        state.comparisonReady = false;
        state.validation = null;
        renderAll();
      });

      dom.smiles.addEventListener("input", () => {
        const val = dom.smiles.value;
        state[sideKey].smiles = val;
        const ex = state[sideKey].selectedKey ? EXAMPLE_MAP.get(state[sideKey].selectedKey) : null;
        if (ex && val.trim() !== ex.smiles) {
          state[sideKey].selectedKey = "";
        }
        if (state[sideKey].libraryMolecule && val.trim() !== state[sideKey].libraryMolecule.smiles) {
          state[sideKey].libraryMolecule = null;
        }
        state[sideKey].status = val.trim() ? "waiting" : "empty";
        state[sideKey].statusMessage = "";
        state[sideKey].svg = null;
        state[sideKey].properties = null;
        state.comparisonReady = false;
        state.validation = null;
        renderAll();
      });

      dom.generateBtn.addEventListener("click", async () => {
        state.validation = null;
        state.comparisonReady = false;
        await processSide(sideKey);
        renderAll();
      });
    });

    // Swap A <-> B
    if (swapBtn) {
      swapBtn.addEventListener("click", () => {
        const prevA = { ...state.a };
        state.a = { ...state.b };
        state.b = prevA;
        state.validation = null;
        if (state.comparisonReady && !(state.a.status === "generated" && state.b.status === "generated")) {
          state.comparisonReady = false;
        }
        renderAll();
      });
    }

    // Clear Comparison
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.a = createEmptySide();
        state.b = createEmptySide();
        state.validation = null;
        state.comparisonReady = false;
        elements.a.smiles.value = "";
        elements.b.smiles.value = "";
        renderAll();
      });
    }

    // Compare Molecules
    compareBtn.addEventListener("click", async () => {
      if (state.isComparing) return;

      const trimmedA = state.a.smiles.trim();
      const trimmedB = state.b.smiles.trim();

      if (!trimmedA || !trimmedB) {
        const missing =
          !trimmedA && !trimmedB
            ? "both Molecule A and Molecule B"
            : !trimmedA
              ? "Molecule A"
              : "Molecule B";
        state.comparisonReady = false;
        state.validation = {
          type: "error",
          badge: "Missing input",
          message: `Please enter a SMILES string for ${missing} before comparing.`,
        };
        renderAll();
        return;
      }

      state.isComparing = true;
      state.comparisonReady = false;
      state.validation = null;
      renderAll();

      try {
        const [resA, resB] = await Promise.all([processSide("a"), processSide("b")]);

        if (!resA.ok || !resB.ok) {
          state.comparisonReady = false;
          if (resA.reason === "unavailable" || resB.reason === "unavailable") {
            state.validation = {
              type: "error",
              badge: "Parser unavailable",
              message:
                "Chemistry parser and calculation engine (OpenChemLib) could not be loaded. Check internet access to run molecular comparisons.",
            };
          } else {
            const invalidList = [];
            if (!resA.ok) invalidList.push(`Molecule A (${state.a.statusMessage})`);
            if (!resB.ok) invalidList.push(`Molecule B (${state.b.statusMessage})`);
            state.validation = {
              type: "error",
              badge: "Comparison blocked",
              message: `Could not compare molecules: ${invalidList.join(" · ")}`,
            };
          }
          return;
        }

        state.comparisonReady = true;
        state.validation = {
          type: "received",
          badge: "Comparison complete",
          message: "Both SMILES structures were parsed and their supported properties compared below.",
        };
      } finally {
        state.isComparing = false;
        renderAll();
      }
    });

    // Restore slots from Molecule Library or prior Compare session
    const applyStoredSlot = (sideKey, slotData) => {
      if (!slotData || !slotData.smiles) return;
      const libMol =
        slotData.id &&
        window.MolecularLibraryData &&
        typeof window.MolecularLibraryData.getById === "function"
          ? window.MolecularLibraryData.getById(slotData.id)
          : null;

      if (slotData.id && EXAMPLE_MAP.has(slotData.id)) {
        state[sideKey].selectedKey = slotData.id;
      }
      if (libMol) {
        state[sideKey].libraryMolecule = libMol;
      } else if (slotData.name && slotData.name !== "Custom Molecule") {
        state[sideKey].libraryMolecule = {
          id: slotData.id || "",
          name: slotData.name,
          formula: slotData.formula || "",
          smiles: slotData.smiles,
        };
      }
      state[sideKey].smiles = slotData.smiles;
      state[sideKey].status = "waiting";
    };

    if (window.MolecularLibraryData && typeof window.MolecularLibraryData.readCompareSlots === "function") {
      const stored = window.MolecularLibraryData.readCompareSlots();
      applyStoredSlot("a", stored.a);
      applyStoredSlot("b", stored.b);
    }

    // URL query fallback if storage was unavailable
    const urlParams = new URLSearchParams(window.location.search);
    const loadedSlot = urlParams.get("loaded");
    const loadedMolId = urlParams.get("molecule");
    if ((loadedSlot === "a" || loadedSlot === "b") && loadedMolId) {
      const libMol =
        window.MolecularLibraryData && typeof window.MolecularLibraryData.getById === "function"
          ? window.MolecularLibraryData.getById(loadedMolId)
          : EXAMPLE_MAP.get(loadedMolId);
      if (libMol && !state[loadedSlot].smiles) {
        applyStoredSlot(loadedSlot, libMol);
      }
    }

    renderAll();

    // Auto-render any restored molecules so previews appear immediately
    ["a", "b"].forEach((sideKey) => {
      if (state[sideKey].smiles.trim()) {
        processSide(sideKey).then(() => renderAll());
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMoleculeComparison);
  } else {
    initMoleculeComparison();
  }
})();
