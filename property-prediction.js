/**
 * MolecularAI — Prediction Lab Controller
 * Connects to Phases 3 & 4 via MolecularInputBridge and molecularai:statechange.
 * Computes supported cheminformatics descriptors via OpenChemLib and displays
 * verified reference constants (boiling/melting points) for known molecules,
 * logging completed runs to Prediction History without fabricating AI inference.
 */

(function () {
  "use strict";

  const PROPERTY_CATALOG = [
    {
      id: "molecular-weight",
      name: "Molecular Weight",
      unit: "g/mol",
      category: "Physical properties",
      description: "Total molecular mass derived from atomic composition (g/mol).",
      available: true,
    },
    {
      id: "logp",
      name: "LogP",
      unit: "Dimensionless",
      category: "Chemical properties",
      description: "Octanol\u2013water partition coefficient reflecting hydrophobic vs. hydrophilic balance.",
      available: true,
    },
    {
      id: "tpsa",
      name: "Polar Surface Area (TPSA)",
      unit: "\u00C5\u00B2",
      category: "Chemical properties",
      description: "Surface sum over polar atoms, commonly used to assess polarity and permeability.",
      available: true,
    },
    {
      id: "hbd",
      name: "Hydrogen Bond Donors",
      unit: "Count",
      category: "Chemical properties",
      description: "Number of hydrogen atoms attached to electronegative atoms such as O or N.",
      available: true,
    },
    {
      id: "hba",
      name: "Hydrogen Bond Acceptors",
      unit: "Count",
      category: "Chemical properties",
      description: "Number of electronegative atoms with lone pairs able to accept hydrogen bonds.",
      available: true,
    },
    {
      id: "rotatable-bonds",
      name: "Rotatable Bonds",
      unit: "Count",
      category: "Chemical properties",
      description: "Number of single non-ring bonds allowing free rotation, indicating conformational flexibility.",
      available: true,
    },
    {
      id: "boiling-point",
      name: "Boiling Point",
      unit: "\u00B0C",
      category: "Phase transitions",
      description: "Standard atmospheric boiling point (literature reference when compound is known).",
      available: true,
    },
    {
      id: "melting-point",
      name: "Melting Point",
      unit: "\u00B0C",
      category: "Phase transitions",
      description: "Standard atmospheric melting point (literature reference when compound is known).",
      available: true,
    },
  ];

  const INITIAL_PROGRESS = [
    { key: "reading", label: "Reading molecular input", state: "pending", stateText: "Pending" },
    { key: "processing", label: "Processing molecular representation", state: "pending", stateText: "Pending" },
    { key: "preparing", label: "Computing descriptors & reference lookup", state: "pending", stateText: "Pending" },
    { key: "generating", label: "Updating results & history", state: "pending", stateText: "Pending" },
  ];

  const state = {
    selectedIds: new Set(["molecular-weight", "logp", "tpsa", "hbd", "hba", "rotatable-bonds", "boiling-point", "melting-point"]),
    isRunning: false,
    validation: null,
    progress: INITIAL_PROGRESS.map((step) => ({ ...step })),
    results: null,
    lastMoleculeSignature: "",
  };

  function waitStep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function getSnapshotSafe() {
    if (window.MolecularInputBridge && typeof window.MolecularInputBridge.getSnapshot === "function") {
      return window.MolecularInputBridge.getSnapshot();
    }
    return {
      smiles: "",
      rawLength: 0,
      maxLength: 500,
      moleculeName: "",
      moleculeId: "",
      knownMolecule: null,
      detailsStatus: "Awaiting molecular analysis",
      viewerStatus: "no-molecule",
      svg: null,
    };
  }

  function buildComputedRecords(selectedProps, oclProps, knownMol) {
    const isIonicSalt = knownMol && knownMol.id === "sodium-chloride";

    return selectedProps.map((prop) => {
      if (prop.id === "molecular-weight") {
        if (oclProps && typeof oclProps.molecularWeight === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: Number(oclProps.molecularWeight.toFixed(2)),
            unit: prop.unit,
            method: "Calculated by chemistry library (OpenChemLib)",
            status: "Calculated by chemistry library",
          };
        }
        if (knownMol && typeof knownMol.molecularWeight === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: knownMol.molecularWeight,
            unit: prop.unit,
            method: "Demo interface / Reference",
            status: "Demo interface",
          };
        }
      }

      if (prop.id === "logp") {
        if (!isIonicSalt && oclProps && typeof oclProps.logP === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: Number(oclProps.logP.toFixed(2)),
            unit: prop.unit,
            method: "Calculated by chemistry library (OpenChemLib)",
            status: "Calculated by chemistry library",
          };
        }
      }

      if (prop.id === "tpsa") {
        if (oclProps && typeof oclProps.tpsa === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: Number(oclProps.tpsa.toFixed(2)),
            unit: prop.unit,
            method: "Calculated by chemistry library (OpenChemLib)",
            status: "Calculated by chemistry library",
          };
        }
      }

      if (prop.id === "hbd") {
        if (oclProps && typeof oclProps.hbd === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: Math.round(oclProps.hbd),
            unit: prop.unit,
            method: "Calculated by chemistry library (OpenChemLib)",
            status: "Calculated by chemistry library",
          };
        }
      }

      if (prop.id === "hba") {
        if (oclProps && typeof oclProps.hba === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: Math.round(oclProps.hba),
            unit: prop.unit,
            method: "Calculated by chemistry library (OpenChemLib)",
            status: "Calculated by chemistry library",
          };
        }
      }

      if (prop.id === "rotatable-bonds") {
        if (oclProps && typeof oclProps.rotatableBonds === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: Math.round(oclProps.rotatableBonds),
            unit: prop.unit,
            method: "Calculated by chemistry library (OpenChemLib)",
            status: "Calculated by chemistry library",
          };
        }
        if (knownMol && typeof knownMol.rotatableBonds === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: knownMol.rotatableBonds,
            unit: prop.unit,
            method: "Reference descriptor (Curated database)",
            status: "Reference descriptor",
          };
        }
      }

      if (prop.id === "boiling-point") {
        if (knownMol && typeof knownMol.boilingPointC === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: knownMol.boilingPointC,
            displayNote: knownMol.boilingPoint,
            unit: prop.unit,
            method: "Demo interface / Literature reference",
            status: "Demo interface",
          };
        }
        if (knownMol && knownMol.boilingPoint) {
          return {
            id: prop.id,
            name: prop.name,
            value: null,
            displayText: knownMol.boilingPoint,
            unit: prop.unit,
            method: "Demo interface / Literature reference",
            status: "Demo interface",
          };
        }
      }

      if (prop.id === "melting-point") {
        if (knownMol && typeof knownMol.meltingPointC === "number") {
          return {
            id: prop.id,
            name: prop.name,
            value: knownMol.meltingPointC,
            displayNote: knownMol.meltingPoint,
            unit: prop.unit,
            method: "Demo interface / Literature reference",
            status: "Demo interface",
          };
        }
      }

      return {
        id: prop.id,
        name: prop.name,
        value: null,
        unit: prop.unit,
        method: "Not available (no trained ML model connected)",
        status: "Not available",
      };
    });
  }

  function initPropertyPrediction() {
    const emptyNoticeEl = document.getElementById("pred-empty-notice");
    const selectedContentEl = document.getElementById("pred-selected-content");
    const predMolNameEl = document.getElementById("pred-mol-name");
    const predMolSmilesEl = document.getElementById("pred-mol-smiles");
    const predMolPreviewEl = document.getElementById("pred-mol-preview");
    const predMolStatusEl = document.getElementById("pred-mol-status");
    const changeMolBtn = document.getElementById("pred-change-molecule-btn");
    const compareMolBtn = document.getElementById("pred-compare-mol-btn");

    const propertyCheckboxes = Array.from(document.querySelectorAll(".property-checkbox[data-prop-id]"));
    const selectedCountEl = document.getElementById("pred-selected-count");
    const selectAllBtn = document.getElementById("pred-select-all-btn");
    const clearSelectionBtn = document.getElementById("pred-clear-selection-btn");

    const runBtn = document.getElementById("run-prediction-btn");
    const predValidationEl = document.getElementById("pred-validation-feedback");
    const progressListEl = document.getElementById("pred-progress-list");
    const resultsContainerEl = document.getElementById("pred-results-container");

    if (!runBtn || !progressListEl || !resultsContainerEl) {
      return;
    }

    function resetProgress() {
      state.progress = INITIAL_PROGRESS.map((step) => ({ ...step }));
    }

    function setProgressStep(key, stepState, stateText) {
      state.progress = state.progress.map((step) =>
        step.key === key ? { ...step, state: stepState, stateText } : step
      );
      renderProgress();
    }

    function renderSelectedMolecule(snapshot) {
      const hasMolecule = Boolean(snapshot.smiles);

      if (emptyNoticeEl) emptyNoticeEl.hidden = hasMolecule;
      if (selectedContentEl) selectedContentEl.hidden = !hasMolecule;
      if (compareMolBtn) compareMolBtn.disabled = !hasMolecule;

      if (!hasMolecule) return;

      if (predMolNameEl) predMolNameEl.textContent = snapshot.moleculeName || "Custom Molecule";
      if (predMolSmilesEl) predMolSmilesEl.textContent = snapshot.smiles;

      if (predMolPreviewEl) {
        if (snapshot.svg) {
          predMolPreviewEl.innerHTML = snapshot.svg;
        } else if (snapshot.viewerStatus === "invalid") {
          predMolPreviewEl.innerHTML =
            '<span class="selected-mol-preview-empty">Structure preview unavailable (Invalid SMILES).</span>';
        } else {
          predMolPreviewEl.innerHTML =
            '<span class="selected-mol-preview-empty">Structure ready &mdash; click Run Analysis or Generate Structure.</span>';
        }
      }

      if (predMolStatusEl) {
        predMolStatusEl.textContent = snapshot.detailsStatus || "Awaiting molecular analysis";
        predMolStatusEl.className = "viewer-status-pill";
        if (snapshot.viewerStatus === "generated") {
          predMolStatusEl.classList.add("viewer-status-pill--success");
        } else if (snapshot.viewerStatus === "invalid" || snapshot.viewerStatus === "unavailable") {
          predMolStatusEl.classList.add("viewer-status-pill--error");
        }
      }
    }

    function renderPropertySelection() {
      propertyCheckboxes.forEach((checkbox) => {
        const propId = checkbox.getAttribute("data-prop-id");
        const optionLabel = checkbox.closest(".property-option");
        const isChecked = !checkbox.disabled && state.selectedIds.has(propId);
        checkbox.checked = isChecked;
        if (optionLabel) {
          optionLabel.classList.toggle("is-checked", isChecked);
        }
      });

      if (selectedCountEl) {
        const count = state.selectedIds.size;
        selectedCountEl.textContent = `${count} ${count === 1 ? "property" : "properties"} selected`;
      }
    }

    function renderValidation() {
      if (!predValidationEl) return;

      if (!state.validation) {
        predValidationEl.className = "validation-box";
        predValidationEl.innerHTML = `
          <div class="validation-badges">
            <span class="state-badge state-badge--pending">OpenChemLib + Reference Constants</span>
          </div>
          <p class="validation-message">
            Select target properties and click <strong>Run Prediction</strong> to compute OpenChemLib descriptors and display available reference constants.
          </p>
        `;
        return;
      }

      const { type, badge, message } = state.validation;
      if (type === "error") {
        predValidationEl.className = "validation-box validation-box--empty";
        predValidationEl.innerHTML = `
          <div class="validation-badges"><span class="state-badge state-badge--error"></span></div>
          <p class="validation-message"></p>
        `;
      } else {
        predValidationEl.className = "validation-box validation-box--received";
        predValidationEl.innerHTML = `
          <div class="validation-badges"><span class="state-badge state-badge--received"></span></div>
          <p class="validation-message"></p>
        `;
      }

      predValidationEl.querySelector(".state-badge").textContent = badge;
      predValidationEl.querySelector(".validation-message").textContent = message;
    }

    function renderProgress() {
      progressListEl.innerHTML = state.progress
        .map((step, index) => {
          const stateClass =
            step.state === "active"
              ? " is-active"
              : step.state === "done"
                ? " is-done"
                : step.state === "error"
                  ? " is-error"
                  : "";
          return `
            <li class="progress-item${stateClass}">
              <span class="progress-step-label">
                <span class="progress-step-num">0${index + 1}</span>
                <span>${step.label}</span>
              </span>
              <span class="progress-step-state">${step.stateText}</span>
            </li>
          `;
        })
        .join("");
    }

    function renderResults() {
      if (!state.results || !Array.isArray(state.results.computedRecords)) {
        resultsContainerEl.innerHTML = `
          <div class="results-empty">
            Select a molecule and properties above, then click Run Prediction to view calculated descriptors and reference values.
          </div>
        `;
        return;
      }

      const { moleculeName, smiles, computedRecords } = state.results;
      const rowsHtml = computedRecords
        .map((rec) => {
          const valText =
            typeof rec.value === "number"
              ? `${rec.value} ${rec.unit}`
              : rec.displayText
                ? rec.displayText
                : "Unavailable";
          return `
            <tr>
              <td><strong>${rec.name}</strong></td>
              <td><span class="${typeof rec.value === "number" ? "dash-num-value" : "results-value-placeholder"}">${valText}</span></td>
              <td><span class="dash-method">${rec.method}</span></td>
            </tr>
          `;
        })
        .join("");

      resultsContainerEl.innerHTML = `
        <div class="results-demo-banner">
          <span><strong>Cheminformatics &amp; Reference Summary</strong> (External AI/ML model not connected)</span>
          <span class="demo-badge">OpenChemLib + Reference</span>
        </div>
        <p style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 0.9rem;">
          Analyzed compound: <strong></strong> (<code class="preview-smiles-code"></code>)
        </p>
        <div class="table-scroll-wrap">
          <table class="results-table">
            <thead>
              <tr>
                <th>Property</th>
                <th>Value</th>
                <th>Source / Method</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      `;

      const strongEl = resultsContainerEl.querySelector("p strong");
      const codeEl = resultsContainerEl.querySelector("p code");
      if (strongEl) strongEl.textContent = moleculeName || "Custom Molecule";
      if (codeEl) codeEl.textContent = smiles;
    }

    function getPredictionSnapshot() {
      const molSnapshot = getSnapshotSafe();
      const selectedProperties = PROPERTY_CATALOG.filter(
        (p) => p.available && state.selectedIds.has(p.id)
      );
      return {
        molecule: molSnapshot,
        selectedProperties,
        isRunning: state.isRunning,
        modeLabel: "OpenChemLib Descriptors & Reference Constants (No External ML Model)",
        results: state.results,
      };
    }

    function notifyPredictionChange() {
      document.dispatchEvent(
        new CustomEvent("molecularai:predictionchange", {
          detail: getPredictionSnapshot(),
        })
      );
    }

    function renderAll() {
      const snapshot = getSnapshotSafe();
      renderSelectedMolecule(snapshot);
      renderPropertySelection();
      renderValidation();
      renderProgress();
      renderResults();
      runBtn.disabled = state.isRunning;
      runBtn.textContent = state.isRunning ? "Analyzing..." : "Run Prediction";
      notifyPredictionChange();
    }

    document.addEventListener("molecularai:statechange", (event) => {
      const snapshot = event.detail || getSnapshotSafe();
      const signature = `${snapshot.smiles}::${snapshot.moleculeName}`;
      if (signature !== state.lastMoleculeSignature) {
        state.lastMoleculeSignature = signature;
        state.results = null;
        state.validation = null;
        resetProgress();
      }
      renderSelectedMolecule(snapshot);
      renderValidation();
      renderProgress();
      renderResults();
      notifyPredictionChange();
    });

    if (changeMolBtn) {
      changeMolBtn.addEventListener("click", () => {
        const inputSection = document.getElementById("molecular-input-section");
        if (inputSection) {
          inputSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        if (window.MolecularInputBridge && typeof window.MolecularInputBridge.focusInput === "function") {
          setTimeout(() => window.MolecularInputBridge.focusInput(), 250);
        }
      });
    }

    if (compareMolBtn) {
      compareMolBtn.addEventListener("click", () => {
        const snap = getSnapshotSafe();
        if (!snap.smiles || !window.MolecularLibraryData) return;
        const slots = window.MolecularLibraryData.readCompareSlots();
        const entry = {
          id: snap.moleculeId || "",
          name: snap.moleculeName || "Custom Molecule",
          formula: snap.knownMolecule ? snap.knownMolecule.formula : "",
          smiles: snap.smiles,
        };
        if (!slots.a) {
          slots.a = entry;
          window.MolecularLibraryData.writeCompareSlots(slots);
          window.location.href = `compare.html?loaded=a`;
        } else if (!slots.b) {
          slots.b = entry;
          window.MolecularLibraryData.writeCompareSlots(slots);
          window.location.href = `compare.html?loaded=b`;
        } else {
          slots.a = entry;
          window.MolecularLibraryData.writeCompareSlots(slots);
          window.location.href = `compare.html?loaded=a`;
        }
      });
    }

    propertyCheckboxes.forEach((checkbox) => {
      if (checkbox.disabled) return;
      checkbox.addEventListener("change", () => {
        const propId = checkbox.getAttribute("data-prop-id");
        if (checkbox.checked) state.selectedIds.add(propId);
        else state.selectedIds.delete(propId);
        state.validation = null;
        renderPropertySelection();
        renderValidation();
        notifyPredictionChange();
      });
    });

    if (selectAllBtn) {
      selectAllBtn.addEventListener("click", () => {
        PROPERTY_CATALOG.filter((p) => p.available).forEach((p) => state.selectedIds.add(p.id));
        state.validation = null;
        renderPropertySelection();
        renderValidation();
        notifyPredictionChange();
      });
    }

    if (clearSelectionBtn) {
      clearSelectionBtn.addEventListener("click", () => {
        state.selectedIds.clear();
        state.validation = null;
        renderPropertySelection();
        renderValidation();
        notifyPredictionChange();
      });
    }

    runBtn.addEventListener("click", async () => {
      if (state.isRunning) return;

      const initialSnapshot = getSnapshotSafe();
      if (!initialSnapshot.smiles) {
        state.validation = {
          type: "error",
          badge: "No molecule entered",
          message: "No molecule selected. Enter a SMILES structure in the Molecular Input section first.",
        };
        renderValidation();
        return;
      }

      if (initialSnapshot.smiles.length > initialSnapshot.maxLength) {
        state.validation = {
          type: "error",
          badge: "Input too long",
          message: "The current SMILES string exceeds the character limit.",
        };
        renderValidation();
        return;
      }

      if (state.selectedIds.size === 0) {
        state.validation = {
          type: "error",
          badge: "No properties selected",
          message: "Select at least one property under Select Properties to Predict.",
        };
        renderValidation();
        return;
      }

      state.isRunning = true;
      state.validation = null;
      state.results = null;
      resetProgress();
      renderAll();

      try {
        setProgressStep("reading", "active", "In progress");
        await waitStep(70);
        setProgressStep("reading", "done", "Completed");

        setProgressStep("processing", "active", "In progress");
        if (
          initialSnapshot.viewerStatus !== "generated" &&
          window.MolecularInputBridge &&
          typeof window.MolecularInputBridge.parseAndRenderCurrent === "function"
        ) {
          await window.MolecularInputBridge.parseAndRenderCurrent();
        }
        const snapshotAfterParse = getSnapshotSafe();

        if (
          snapshotAfterParse.viewerStatus === "invalid" ||
          snapshotAfterParse.viewerStatus === "unsupported" ||
          snapshotAfterParse.viewerStatus === "unavailable"
        ) {
          const reasonLabel = snapshotAfterParse.detailsStatus || "Parsing failed";
          setProgressStep("processing", "error", `Failed (${reasonLabel})`);
          state.validation = {
            type: "error",
            badge: reasonLabel,
            message: "Molecular processing cannot run until a valid, supported SMILES structure is parsed.",
          };
          return;
        }
        setProgressStep("processing", "done", "Completed");

        setProgressStep("preparing", "active", "In progress");
        let oclProps =
          snapshotAfterParse.parsedResult && snapshotAfterParse.parsedResult.properties
            ? snapshotAfterParse.parsedResult.properties
            : null;
        if (!oclProps && window.MolecularRenderer && typeof window.MolecularRenderer.parseAndCalculate === "function") {
          const calc = await window.MolecularRenderer.parseAndCalculate(
            snapshotAfterParse.smiles,
            "pred-calc-tmp"
          );
          if (calc.ok && calc.properties) {
            oclProps = calc.properties;
          }
        }

        const selectedProps = PROPERTY_CATALOG.filter(
          (p) => p.available && state.selectedIds.has(p.id)
        );
        const computedRecords = buildComputedRecords(
          selectedProps,
          oclProps,
          snapshotAfterParse.knownMolecule
        );
        setProgressStep("preparing", "done", `Completed (${computedRecords.length} properties)`);

        setProgressStep("generating", "active", "In progress");
        await waitStep(70);

        state.results = {
          moleculeName: snapshotAfterParse.moleculeName || "Custom Molecule",
          smiles: snapshotAfterParse.smiles,
          modeLabel: "Calculated by chemistry library (OpenChemLib) + Demo interface reference",
          properties: selectedProps,
          computedRecords,
        };

        // Log run to Prediction History
        if (
          window.MolecularLibraryData &&
          typeof window.MolecularLibraryData.addPredictionHistory === "function"
        ) {
          const propsSummary = {};
          computedRecords.forEach((rec) => {
            if (typeof rec.value === "number") {
              const keyMap = {
                "molecular-weight": "molecularWeight",
                logp: "logP",
                tpsa: "tpsa",
                hbd: "hbd",
                hba: "hba",
                "rotatable-bonds": "rotatableBonds",
                "boiling-point": "boilingPoint",
                "melting-point": "meltingPoint",
              };
              const shortKey = keyMap[rec.id] || rec.id;
              propsSummary[shortKey] = { value: rec.value, unit: rec.unit, method: rec.method };
            }
          });

          window.MolecularLibraryData.addPredictionHistory({
            id: `run-${Date.now()}`,
            moleculeId: snapshotAfterParse.moleculeId || "",
            moleculeName: state.results.moleculeName,
            formula:
              snapshotAfterParse.parsedFormula ||
              (snapshotAfterParse.knownMolecule ? snapshotAfterParse.knownMolecule.formula : "\u2014"),
            smiles: state.results.smiles,
            timestamp: new Date().toLocaleString(),
            source: oclProps ? "Calculated by chemistry library" : "Demo interface",
            properties: propsSummary,
          });
        }

        setProgressStep("generating", "done", "Completed");
        state.validation = {
          type: "received",
          badge: "Analysis complete",
          message:
            "Calculated available OpenChemLib descriptors and reference constants. Results and history updated below.",
        };
      } finally {
        state.isRunning = false;
        renderAll();
      }
    });

    window.PredictionStateBridge = {
      getSnapshot: getPredictionSnapshot,
    };

    const initial = getSnapshotSafe();
    state.lastMoleculeSignature = `${initial.smiles}::${initial.moleculeName}`;
    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPropertyPrediction);
  } else {
    initPropertyPrediction();
  }
})();
