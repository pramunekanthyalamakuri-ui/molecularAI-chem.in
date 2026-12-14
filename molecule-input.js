/**
 * MolecularAI — Molecular Input, SMILES Validation, Details & Structure Viewer
 * Pipeline: SMILES Input -> OpenChemLib Parser -> Molecular Object -> 2D Coordinates -> SVG & Descriptors.
 * Distinguishes: Empty input, Invalid SMILES, Successfully parsed molecular structure,
 * Unsupported parsing, and Parser unavailable.
 */

(function () {
  "use strict";

  const MAX_SMILES_LENGTH = 500;
  const MIN_ZOOM = 0.6;
  const MAX_ZOOM = 2.4;
  const ZOOM_STEP = 0.2;
  const PREDICT_STORAGE_KEY = "molecularai_predict_input_v1";

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.left = "-9999px";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (ok) resolve();
        else reject(new Error("Copy failed"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildCatalog() {
    if (
      window.MolecularLibraryData &&
      Array.isArray(window.MolecularLibraryData.MOLECULE_LIBRARY)
    ) {
      return window.MolecularLibraryData.MOLECULE_LIBRARY.map((m) => ({
        key: m.id,
        id: m.id,
        name: m.name,
        formula: m.formula,
        asciiFormula: m.asciiFormula || m.formula,
        smiles: m.smiles,
        category: m.category,
        tags: m.tags,
        molecularWeight: m.molecularWeight,
        logP: m.logP,
        tpsa: m.tpsa,
        hbd: m.hbd,
        hba: m.hba,
        rotatableBonds: m.rotatableBonds,
        atomCount: m.atomCount,
        boilingPoint: m.boilingPoint,
        meltingPoint: m.meltingPoint,
        boilingPointC: m.boilingPointC,
        meltingPointC: m.meltingPointC,
      }));
    }
    return [
      { key: "water", id: "water", name: "Water", formula: "H\u2082O", asciiFormula: "H2O", smiles: "O" },
      { key: "methane", id: "methane", name: "Methane", formula: "CH\u2084", asciiFormula: "CH4", smiles: "C" },
      { key: "ethanol", id: "ethanol", name: "Ethanol", formula: "C\u2082H\u2086O", asciiFormula: "C2H6O", smiles: "CCO" },
      { key: "acetic-acid", id: "acetic-acid", name: "Acetic Acid", formula: "C\u2082H\u2084O\u2082", asciiFormula: "C2H4O2", smiles: "CC(=O)O" },
      {
        key: "caffeine",
        id: "caffeine",
        name: "Caffeine",
        formula: "C\u2088H\u2081\u2080N\u2084O\u2082",
        asciiFormula: "C8H10N4O2",
        smiles: "Cn1c(=O)c2c(ncn2C)n(C)c1=O",
      },
    ];
  }

  function initMoleculeInputWorkspace() {
    const EXAMPLE_MOLECULES = buildCatalog();
    const EXAMPLE_MAP = new Map(EXAMPLE_MOLECULES.map((item) => [item.key, item]));

    const state = {
      selectedKey: "",
      libraryMolecule: null,
      smiles: "",
      validation: null,
      detailsStatus: "Empty input",
      viewerMode: "2d", // OpenChemLib real 2D SVG rendering primary; 3D optional
      show3DLabels: true,
      copyFeedbackTimer: null,
      viewer: {
        status: "empty", // "empty" | "waiting" | "parsing" | "generated" | "invalid" | "unsupported" | "unavailable"
        message: "",
        svg: null,
        parsedFormula: null,
        submittedName: "",
        submittedSmiles: "",
        submittedId: "",
        atomCount: null,
        heavyAtomCount: null,
        bondCount: null,
        ringCount: null,
        properties: null,
        zoom: 1,
      },
    };

    const searchInputEl = document.getElementById("example-search-input");
    const categoryFilterEl = document.getElementById("example-category-filter");
    const selectEl = document.getElementById("example-select");
    const previewStripEl = document.getElementById("example-preview-strip");
    const previewNameEl = document.getElementById("example-preview-name");
    const previewFormulaEl = document.getElementById("example-preview-formula");
    const loadBtn = document.getElementById("load-example-btn");
    const clearBtn = document.getElementById("clear-input-btn");
    const checkBtn = document.getElementById("check-input-btn");
    const generateBtn = document.getElementById("generate-structure-btn");
    const textareaEl = document.getElementById("smiles-input");
    const charCountEl = document.getElementById("smiles-char-count");
    const validationBoxEl = document.getElementById("validation-feedback");

    const detailNameEl = document.getElementById("detail-name");
    const detailSmilesEl = document.getElementById("detail-smiles");
    const detailCopySmilesBtn = document.getElementById("detail-copy-smiles-btn");
    const detailFormulaEl = document.getElementById("detail-formula");
    const detailStatusEl = document.getElementById("detail-status");
    const detailDescriptorsEl = document.getElementById("detail-descriptors-summary");

    // Viewer elements
    const viewer2DCanvasEl = document.getElementById("viewer-canvas");
    const viewer3DWrapEl = document.getElementById("viewer-3d-wrap");
    const viewer3DCanvasEl = document.getElementById("viewer-3d-canvas");
    const mode3DBtn = document.getElementById("viewer-mode-3d");
    const mode2DBtn = document.getElementById("viewer-mode-2d");
    const labels3DBtn = document.getElementById("viewer-3d-labels");
    const zoomInBtn = document.getElementById("viewer-zoom-in");
    const zoomOutBtn = document.getElementById("viewer-zoom-out");
    const fitViewBtn = document.getElementById("viewer-fit-view");
    const resetViewBtn = document.getElementById("viewer-reset-view");
    const downloadSvgBtn = document.getElementById("viewer-download-svg");
    const zoomReadoutEl = document.getElementById("viewer-zoom-readout");
    const viewerCaptionEl = document.getElementById("viewer-caption-mode");
    const viewerNameEl = document.getElementById("viewer-info-name");
    const viewerSmilesEl = document.getElementById("viewer-info-smiles");
    const viewerAtomsEl = document.getElementById("viewer-info-atoms");
    const viewerBondsEl = document.getElementById("viewer-info-bonds");
    const viewerRingsEl = document.getElementById("viewer-info-rings");
    const viewerStatusEl = document.getElementById("viewer-info-status");

    if (!selectEl || !textareaEl || !checkBtn) {
      return;
    }

    const viewer3D =
      viewer3DCanvasEl && window.MolecularViewer3D
        ? window.MolecularViewer3D.createViewer(viewer3DCanvasEl, {
            showLabels: true,
            autoRotate: false,
            onZoomChange: (z) => {
              state.viewer.zoom = z;
              if (zoomReadoutEl) zoomReadoutEl.textContent = `${Math.round(z * 100)}%`;
            },
          })
        : null;

    // Sync dynamic library counts on Prediction Lab labels
    const heroCountEl = document.getElementById("pred-hero-count");
    const panelCountEl = document.getElementById("pred-panel-count");
    const filterHintEl = document.getElementById("pred-filter-hint");
    const refDatasetEl = document.getElementById("pred-ref-dataset-text");
    const refLibCountEl = document.getElementById("pred-ref-lib-count");
    const totalAvailable = EXAMPLE_MOLECULES.length;
    if (heroCountEl) heroCountEl.textContent = String(totalAvailable);
    if (panelCountEl) panelCountEl.textContent = `${totalAvailable} Reference Compounds + Custom SMILES`;
    if (filterHintEl) filterHintEl.textContent = `Filter ${totalAvailable} reference compounds`;
    if (refDatasetEl) refDatasetEl.textContent = `${totalAvailable}-molecule curated dataset`;
    if (refLibCountEl) refLibCountEl.textContent = `${totalAvailable} Molecules Loaded`;

    // Populate category filter if present
    if (categoryFilterEl && window.MolecularLibraryData && Array.isArray(window.MolecularLibraryData.CATEGORIES)) {
      categoryFilterEl.innerHTML = window.MolecularLibraryData.CATEGORIES.map(
        (cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat === "All Molecules" ? "All Categories" : cat)}</option>`
      ).join("");
    }

    function populateDropdown(filterQuery, filterCategory) {
      const q = (filterQuery || "").trim().toLowerCase();
      const cat = filterCategory !== undefined ? filterCategory : (categoryFilterEl ? categoryFilterEl.value : "All Molecules");
      const matchesCatFn = window.MolecularLibraryData && window.MolecularLibraryData.matchesCategory;
      const prev = selectEl.value || state.selectedKey;

      const filtered = EXAMPLE_MOLECULES.filter((mol) => {
        const catOk =
          !cat || cat === "All Molecules"
            ? true
            : typeof matchesCatFn === "function"
              ? matchesCatFn(mol, cat)
              : mol.category === cat;
        if (!catOk) return false;
        if (!q) return true;
        return (
          mol.name.toLowerCase().includes(q) ||
          mol.formula.toLowerCase().includes(q) ||
          mol.asciiFormula.toLowerCase().includes(q) ||
          (mol.category && mol.category.toLowerCase().includes(q)) ||
          mol.smiles.toLowerCase().includes(q)
        );
      });

      selectEl.innerHTML = `<option value="">Select a predefined molecule (${filtered.length} matching)\u2026</option>`;

      filtered.forEach((mol) => {
        const option = document.createElement("option");
        option.value = mol.key;
        option.textContent = `${mol.name} (${mol.formula}) \u2014 ${mol.category ? mol.category + " \u00B7 " : ""}${mol.smiles}`;
        selectEl.appendChild(option);
      });

      if (prev && Array.from(selectEl.options).some((o) => o.value === prev)) {
        selectEl.value = prev;
      }
    }

    populateDropdown("", "All Molecules");

    function getSelectedExample() {
      return state.selectedKey ? EXAMPLE_MAP.get(state.selectedKey) || null : null;
    }

    function getKnownPredefinedMolecule() {
      const trimmed = state.smiles.trim();
      if (!trimmed) return null;
      const selected = getSelectedExample();
      if (selected && trimmed === selected.smiles) return selected;
      if (state.libraryMolecule && trimmed === state.libraryMolecule.smiles) return state.libraryMolecule;
      if (window.MolecularLibraryData && typeof window.MolecularLibraryData.getBySmiles === "function") {
        return window.MolecularLibraryData.getBySmiles(trimmed);
      }
      return null;
    }

    function getCurrentMoleculeName() {
      const trimmed = state.smiles.trim();
      if (!trimmed) return "";
      const known = getKnownPredefinedMolecule();
      return known ? known.name : "Custom Molecule";
    }

    function formatStatusLabel(statusKey) {
      switch (statusKey) {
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

    function saveInputState() {
      try {
        if (!state.smiles) {
          window.localStorage.removeItem(PREDICT_STORAGE_KEY);
          return;
        }
        window.localStorage.setItem(
          PREDICT_STORAGE_KEY,
          JSON.stringify({
            selectedKey: state.selectedKey,
            libraryMolecule: state.libraryMolecule,
            smiles: state.smiles,
          })
        );
      } catch (_) {}
    }

    function readSavedInputState() {
      try {
        const raw = window.localStorage.getItem(PREDICT_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    function renderCharacterCount() {
      const len = state.smiles.length;
      charCountEl.textContent = `${len} / ${MAX_SMILES_LENGTH} characters`;
      charCountEl.classList.toggle("is-over-limit", len > MAX_SMILES_LENGTH);
    }

    function renderExamplePreview() {
      const known = getKnownPredefinedMolecule() || getSelectedExample();
      if (!known) {
        previewNameEl.textContent = "No example selected";
        previewFormulaEl.textContent = "\u2014";
        previewStripEl.setAttribute("data-has-selection", "false");
        return;
      }
      previewNameEl.textContent = known.name;
      previewFormulaEl.textContent = known.formula;
      previewStripEl.setAttribute("data-has-selection", "true");
    }

    function renderDescriptorSummaryRows() {
      if (!detailDescriptorsEl) return;

      const { status, properties, atomCount, bondCount, ringCount } = state.viewer;
      if (status !== "generated" || !properties) {
        const msg =
          status === "empty"
            ? "Empty input — enter or select a molecule"
            : status === "waiting"
              ? "Click Validate / Generate Structure to calculate"
              : formatStatusLabel(status);
        detailDescriptorsEl.innerHTML = `
          <div class="property-row">
            <div><span class="property-label">Status</span><span class="property-meta">${escapeHtml(
              msg
            )}</span></div>
            <div class="property-value">Not available</div>
          </div>
        `;
        return;
      }

      const formatVal = (val, unit, decimals) =>
        typeof val === "number" && Number.isFinite(val)
          ? `${decimals === 0 ? Math.round(val) : val.toFixed(decimals)} ${unit}`.trim()
          : "Not available";

      detailDescriptorsEl.innerHTML = `
        <div class="property-row">
          <div><span class="property-label">Molecular Weight</span><span class="property-meta">Calculated by chemistry library (OpenChemLib)</span></div>
          <div class="property-value">${formatVal(properties.molecularWeight, "g/mol", 2)}</div>
        </div>
        <div class="property-row">
          <div><span class="property-label">LogP</span><span class="property-meta">Calculated by chemistry library (OpenChemLib)</span></div>
          <div class="property-value">${formatVal(properties.logP, "(dim.)", 2)}</div>
        </div>
        <div class="property-row">
          <div><span class="property-label">TPSA</span><span class="property-meta">Calculated by chemistry library (OpenChemLib)</span></div>
          <div class="property-value">${formatVal(properties.tpsa, "\u00C5\u00B2", 2)}</div>
        </div>
        <div class="property-row">
          <div><span class="property-label">H-Bond Donors / Acceptors</span><span class="property-meta">Calculated by chemistry library (OpenChemLib)</span></div>
          <div class="property-value">${formatVal(properties.hbd, "", 0)} / ${formatVal(properties.hba, "", 0)}</div>
        </div>
        <div class="property-row">
          <div><span class="property-label">Rotatable Bonds</span><span class="property-meta">Calculated by chemistry library (OpenChemLib)</span></div>
          <div class="property-value">${formatVal(properties.rotatableBonds, "", 0)}</div>
        </div>
        <div class="property-row">
          <div><span class="property-label">Atoms / Bonds / Rings</span><span class="property-meta">Graph topology (OpenChemLib)</span></div>
          <div class="property-value">${atomCount ?? "\u2014"} / ${bondCount ?? "\u2014"} / ${
        ringCount ?? "\u2014"
      }</div>
        </div>
      `;
    }

    function renderDetailsPanel() {
      const trimmed = state.smiles.trim();
      const known = getKnownPredefinedMolecule();
      const parsedFormula = state.viewer.parsedFormula;

      if (detailCopySmilesBtn) {
        detailCopySmilesBtn.disabled = !trimmed;
        if (!trimmed) detailCopySmilesBtn.textContent = "Copy SMILES";
      }

      if (!trimmed) {
        detailNameEl.textContent = "None entered";
        detailNameEl.className = "details-value details-value--muted";

        detailSmilesEl.textContent = "\u2014";
        detailSmilesEl.className = "details-value details-value--mono details-value--muted";

        detailFormulaEl.textContent = "\u2014";
        detailFormulaEl.className = "details-value details-value--muted";
      } else if (known) {
        detailNameEl.textContent = known.name;
        detailNameEl.className = "details-value";

        detailSmilesEl.textContent = known.smiles;
        detailSmilesEl.className = "details-value details-value--mono";

        detailFormulaEl.textContent = parsedFormula || known.formula;
        detailFormulaEl.className = "details-value";
      } else {
        detailNameEl.textContent = "Custom Molecule";
        detailNameEl.className = "details-value";

        detailSmilesEl.textContent = trimmed;
        detailSmilesEl.className = "details-value details-value--mono";

        if (parsedFormula) {
          detailFormulaEl.textContent = parsedFormula;
          detailFormulaEl.className = "details-value";
        } else {
          detailFormulaEl.textContent =
            state.viewer.status === "waiting" ? "Pending OpenChemLib parse" : "Not available";
          detailFormulaEl.className = "details-value details-value--muted";
        }
      }

      detailStatusEl.textContent = state.detailsStatus;
      detailStatusEl.className = "details-status-pill";
      renderDescriptorSummaryRows();
    }

    function renderValidationBox() {
      textareaEl.classList.remove("is-error");

      if (!state.validation) {
        validationBoxEl.className = "validation-box";
        validationBoxEl.innerHTML = `
          <div class="validation-badges">
            <span class="state-badge state-badge--pending">${
              state.smiles.trim() ? "Ready for validation" : "Empty input"
            }</span>
          </div>
          <p class="validation-message">
            Type or paste a SMILES string, or choose a predefined molecule, then click <strong>Check Input</strong> or <strong>Generate Structure</strong>.
          </p>
        `;
        return;
      }

      const { type, badges, message } = state.validation;

      if (type === "empty" || type === "error") {
        textareaEl.classList.add("is-error");
        validationBoxEl.className = "validation-box validation-box--empty";
      } else if (type === "warning") {
        validationBoxEl.className = "validation-box validation-box--warning";
      } else if (type === "received") {
        validationBoxEl.className = "validation-box validation-box--received";
      } else {
        validationBoxEl.className = "validation-box";
      }

      const badgesHtml = badges
        .map((badge) => `<span class="state-badge ${badge.variant}">${escapeHtml(badge.label)}</span>`)
        .join("");

      validationBoxEl.innerHTML = `
        <div class="validation-badges">${badgesHtml}</div>
        <p class="validation-message"></p>
      `;
      validationBoxEl.querySelector(".validation-message").textContent = message;
    }

    function computeFitScale() {
      if (!viewer2DCanvasEl) return 1;
      const svgEl = viewer2DCanvasEl.querySelector("svg");
      if (!svgEl) return 1;
      const boxRect = viewer2DCanvasEl.getBoundingClientRect();
      const availW = Math.max(200, boxRect.width - 48);
      const availH = Math.max(180, boxRect.height - 48);
      const naturalW = Number(svgEl.getAttribute("width")) || 520;
      const naturalH = Number(svgEl.getAttribute("height")) || 340;
      const ratio = Math.min(availW / naturalW, availH / naturalH);
      return Number(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, ratio)).toFixed(2));
    }

    function renderViewerCanvas() {
      if (!viewer2DCanvasEl) return;

      const { status, message, svg, zoom, submittedId } = state.viewer;
      const can3D = Boolean(
        viewer3D && submittedId && viewer3D.hasModel(submittedId) && status === "generated"
      );
      const use3D = state.viewerMode === "3d" && can3D;
      const hasSvg = status === "generated" && Boolean(svg);
      const controlsEnabled = use3D || hasSvg;

      if (mode3DBtn) {
        mode3DBtn.classList.toggle("is-active", use3D);
        mode3DBtn.disabled = !can3D;
      }
      if (mode2DBtn) {
        mode2DBtn.classList.toggle("is-active", !use3D);
      }
      if (labels3DBtn) {
        labels3DBtn.disabled = !use3D;
      }
      if (zoomInBtn) zoomInBtn.disabled = !controlsEnabled || zoom >= MAX_ZOOM - 0.01;
      if (zoomOutBtn) zoomOutBtn.disabled = !controlsEnabled || zoom <= MIN_ZOOM + 0.01;
      if (fitViewBtn) fitViewBtn.disabled = !controlsEnabled;
      if (resetViewBtn) resetViewBtn.disabled = !controlsEnabled;
      if (downloadSvgBtn) downloadSvgBtn.disabled = !hasSvg;
      if (zoomReadoutEl) zoomReadoutEl.textContent = `${Math.round(zoom * 100)}%`;

      if (use3D && viewer3DWrapEl) {
        viewer3DWrapEl.hidden = false;
        viewer2DCanvasEl.hidden = true;
        viewer3D.setMolecule(submittedId);
        viewer3D.setZoom(zoom);
        if (viewerCaptionEl) {
          viewerCaptionEl.textContent = "3D Ball-and-Stick Viewer \u00B7 Drag to rotate \u00B7 Scroll to zoom";
        }
        return;
      }

      if (viewer3DWrapEl) viewer3DWrapEl.hidden = true;
      viewer2DCanvasEl.hidden = false;

      if (hasSvg) {
        viewer2DCanvasEl.innerHTML = `<div class="viewer-svg-stage" style="transform: scale(${zoom.toFixed(2)});">${svg}</div>`;
        if (viewerCaptionEl) {
          viewerCaptionEl.textContent = can3D
            ? "2D Molecular Structure (OpenChemLib) \u00B7 Optional 3D view available"
            : "2D Molecular Structure (OpenChemLib)";
        }
        return;
      }

      if (viewerCaptionEl) {
        viewerCaptionEl.textContent = "2D / 3D Molecular Visualization";
      }

      let badgeClass = "viewer-state-badge";
      const titleText = formatStatusLabel(status);
      let bodyText = "";

      if (status === "empty") {
        bodyText = "Select a predefined compound or enter a SMILES string above to generate its 2D chemical structure.";
      } else if (status === "waiting") {
        badgeClass += " viewer-state-badge--active";
        bodyText = "SMILES input is ready. Click Check Input or Generate Structure to parse and draw.";
      } else if (status === "parsing") {
        badgeClass += " viewer-state-badge--active";
        bodyText = "Parsing SMILES, computing 2D coordinates, and extracting descriptors...";
      } else if (status === "invalid") {
        badgeClass += " viewer-state-badge--error";
        bodyText = message || "Invalid SMILES syntax or impossible valence.";
      } else if (status === "unsupported") {
        badgeClass += " viewer-state-badge--error";
        bodyText = message || "Unsupported SMILES syntax or feature for single-molecule 2D rendering.";
      } else if (status === "unavailable") {
        badgeClass += " viewer-state-badge--error";
        bodyText = message || "OpenChemLib parser is unavailable in this environment.";
      }

      viewer2DCanvasEl.innerHTML = `
        <div class="viewer-state">
          <span class="${badgeClass}"></span>
          <h3 class="viewer-state-title"></h3>
          <p class="viewer-state-text"></p>
        </div>
      `;
      viewer2DCanvasEl.querySelector(".viewer-state-badge").textContent = titleText;
      viewer2DCanvasEl.querySelector(".viewer-state-title").textContent = titleText;
      viewer2DCanvasEl.querySelector(".viewer-state-text").textContent = bodyText;
    }

    function renderViewerInfo() {
      if (!viewerStatusEl) return;

      const { status, submittedName, submittedSmiles, atomCount, heavyAtomCount, bondCount, ringCount } = state.viewer;
      const activeName = submittedName || getCurrentMoleculeName();
      const activeSmiles = submittedSmiles || state.smiles.trim();

      if (viewerNameEl) {
        viewerNameEl.textContent = activeName || "\u2014";
        viewerNameEl.className = activeName ? "details-value" : "details-value details-value--muted";
      }

      if (viewerSmilesEl) {
        viewerSmilesEl.textContent = activeSmiles || "\u2014";
        viewerSmilesEl.className = activeSmiles
          ? "details-value details-value--mono"
          : "details-value details-value--mono details-value--muted";
      }

      if (viewerAtomsEl) {
        if (typeof atomCount === "number") {
          viewerAtomsEl.textContent =
            typeof heavyAtomCount === "number" && heavyAtomCount !== atomCount
              ? `${atomCount} total (${heavyAtomCount} heavy)`
              : String(atomCount);
          viewerAtomsEl.className = "details-value";
        } else {
          viewerAtomsEl.textContent = "\u2014";
          viewerAtomsEl.className = "details-value details-value--muted";
        }
      }

      if (viewerBondsEl) {
        viewerBondsEl.textContent = typeof bondCount === "number" ? String(bondCount) : "\u2014";
        viewerBondsEl.className = typeof bondCount === "number" ? "details-value" : "details-value details-value--muted";
      }

      if (viewerRingsEl) {
        viewerRingsEl.textContent = typeof ringCount === "number" ? String(ringCount) : "\u2014";
        viewerRingsEl.className = typeof ringCount === "number" ? "details-value" : "details-value details-value--muted";
      }

      viewerStatusEl.textContent = formatStatusLabel(status);
      viewerStatusEl.className = "viewer-status-pill";
      if (status === "generated") {
        viewerStatusEl.classList.add("viewer-status-pill--success");
      } else if (status === "invalid" || status === "unavailable") {
        viewerStatusEl.classList.add("viewer-status-pill--error");
      } else if (status === "unsupported") {
        viewerStatusEl.classList.add("viewer-status-pill--warning");
      }
    }

    function getSnapshot() {
      const trimmed = state.smiles.trim();
      const known = getKnownPredefinedMolecule();
      return {
        smiles: trimmed,
        rawLength: state.smiles.length,
        maxLength: MAX_SMILES_LENGTH,
        moleculeName: getCurrentMoleculeName(),
        moleculeId: known ? known.id || known.key : "",
        knownMolecule: known || null,
        parsedFormula: state.viewer.parsedFormula || (known ? known.formula : ""),
        detailsStatus: state.detailsStatus,
        viewerStatus: state.viewer.status,
        svg: state.viewer.status === "generated" ? state.viewer.svg : null,
        parsedResult:
          state.viewer.status === "generated"
            ? {
                formula: state.viewer.parsedFormula,
                atomCount: state.viewer.atomCount,
                heavyAtomCount: state.viewer.heavyAtomCount,
                bondCount: state.viewer.bondCount,
                ringCount: state.viewer.ringCount,
                properties: state.viewer.properties,
              }
            : null,
      };
    }

    function notifyStateChange() {
      document.dispatchEvent(
        new CustomEvent("molecularai:statechange", { detail: getSnapshot() })
      );
    }

    function renderAll() {
      renderExamplePreview();
      renderCharacterCount();
      renderDetailsPanel();
      renderValidationBox();
      renderViewerCanvas();
      renderViewerInfo();
      saveInputState();
      notifyStateChange();
    }

    function resetViewerForPendingInput() {
      const trimmed = state.smiles.trim();
      state.detailsStatus = trimmed ? "Ready to parse SMILES" : "Empty input";
      state.viewer = {
        status: trimmed ? "waiting" : "empty",
        message: "",
        svg: null,
        parsedFormula: null,
        submittedName: "",
        submittedSmiles: "",
        submittedId: "",
        atomCount: null,
        heavyAtomCount: null,
        bondCount: null,
        ringCount: null,
        properties: null,
        zoom: 1,
      };
    }

    function applySelectedExample(autoParse) {
      const selected = getSelectedExample();
      if (!selected) {
        state.validation = {
          type: "empty",
          badges: [{ label: "Empty input", variant: "state-badge--error" }],
          message: "Select a molecule from the list first, or enter a SMILES string manually.",
        };
        renderAll();
        selectEl.focus();
        return;
      }

      state.libraryMolecule = selected;
      state.smiles = selected.smiles;
      textareaEl.value = selected.smiles;
      state.validation = null;
      resetViewerForPendingInput();
      renderAll();

      if (autoParse) {
        handleParseAndRender();
      }
    }

    async function handleParseAndRender() {
      const raw = textareaEl.value;
      const trimmed = raw.trim();
      state.smiles = raw;

      if (raw.length === 0 || trimmed.length === 0) {
        state.detailsStatus = "Empty input";
        state.validation = {
          type: "empty",
          badges: [{ label: "Empty input", variant: "state-badge--error" }],
          message:
            raw.length === 0
              ? "Input is empty. Please enter a SMILES string or select a predefined molecule."
              : "Input contains only whitespace. Please enter a valid SMILES string.",
        };
        resetViewerForPendingInput();
        renderAll();
        return;
      }

      if (trimmed.length > MAX_SMILES_LENGTH) {
        state.detailsStatus = "Invalid SMILES";
        state.validation = {
          type: "error",
          badges: [{ label: "Invalid SMILES", variant: "state-badge--error" }],
          message: `Input is too long (${trimmed.length} characters). Keep within ${MAX_SMILES_LENGTH} characters.`,
        };
        state.viewer = {
          status: "invalid",
          message: `Input exceeds the ${MAX_SMILES_LENGTH}-character limit.`,
          svg: null,
          parsedFormula: null,
          submittedName: getCurrentMoleculeName(),
          submittedSmiles: trimmed,
          submittedId: "",
          atomCount: null,
          heavyAtomCount: null,
          bondCount: null,
          ringCount: null,
          properties: null,
          zoom: 1,
        };
        renderAll();
        return;
      }

      const known = getKnownPredefinedMolecule();
      const currentName = known ? known.name : "Custom Molecule";
      const knownId = known ? known.id || known.key : "";

      state.detailsStatus = "Parsing SMILES...";
      state.viewer = {
        status: "parsing",
        message: "",
        svg: null,
        parsedFormula: null,
        submittedName: currentName,
        submittedSmiles: trimmed,
        submittedId: knownId,
        atomCount: null,
        heavyAtomCount: null,
        bondCount: null,
        ringCount: null,
        properties: null,
        zoom: 1,
      };
      renderAll();

      if (!window.MolecularRenderer || typeof window.MolecularRenderer.parseAndCalculate !== "function") {
        state.detailsStatus = "Parser unavailable";
        state.validation = {
          type: "error",
          badges: [{ label: "Parser unavailable", variant: "state-badge--error" }],
          message: "Chemistry parser module is unavailable in this environment.",
        };
        state.viewer.status = "unavailable";
        state.viewer.message = "Chemistry parser module failed to initialize.";
        renderAll();
        return;
      }

      const result = await window.MolecularRenderer.parseAndCalculate(trimmed, "molecular-structure-svg", {
        width: 520,
        height: 340,
        margin: 28,
      });

      if (result.ok) {
        state.detailsStatus = result.statusLabel || "Successfully parsed molecular structure";
        state.validation = {
          type: "received",
          badges: [
            { label: "Successfully parsed molecular structure", variant: "state-badge--received" },
          ],
          message: result.message,
        };
        state.viewer = {
          status: "generated",
          message: "",
          svg: result.svg,
          parsedFormula: result.formula || (known ? known.formula : null),
          submittedName: currentName,
          submittedSmiles: trimmed,
          submittedId: knownId,
          atomCount: result.atomCount,
          heavyAtomCount: result.heavyAtomCount,
          bondCount: result.bondCount,
          ringCount: result.ringCount,
          properties: result.properties || null,
          zoom: 1,
        };
      } else if (result.state === "unavailable") {
        state.detailsStatus = "Parser unavailable";
        state.validation = {
          type: "error",
          badges: [{ label: "Parser unavailable", variant: "state-badge--error" }],
          message: result.message,
        };
        state.viewer = {
          status: "unavailable",
          message: result.message,
          svg: null,
          parsedFormula: null,
          submittedName: currentName,
          submittedSmiles: trimmed,
          submittedId: "",
          atomCount: null,
          heavyAtomCount: null,
          bondCount: null,
          ringCount: null,
          properties: null,
          zoom: 1,
        };
      } else if (result.state === "unsupported") {
        state.detailsStatus = "Unsupported parsing";
        state.validation = {
          type: "warning",
          badges: [{ label: "Unsupported parsing", variant: "state-badge--warning" }],
          message: result.message,
        };
        state.viewer = {
          status: "unsupported",
          message: result.message,
          svg: null,
          parsedFormula: null,
          submittedName: currentName,
          submittedSmiles: trimmed,
          submittedId: "",
          atomCount: null,
          heavyAtomCount: null,
          bondCount: null,
          ringCount: null,
          properties: null,
          zoom: 1,
        };
      } else {
        state.detailsStatus = "Invalid SMILES";
        state.validation = {
          type: "error",
          badges: [{ label: "Invalid SMILES", variant: "state-badge--error" }],
          message: result.message,
        };
        state.viewer = {
          status: "invalid",
          message: result.message,
          svg: null,
          parsedFormula: null,
          submittedName: currentName,
          submittedSmiles: trimmed,
          submittedId: "",
          atomCount: null,
          heavyAtomCount: null,
          bondCount: null,
          ringCount: null,
          properties: null,
          zoom: 1,
        };
      }

      renderAll();
    }

    // Events
    if (searchInputEl) {
      searchInputEl.addEventListener("input", () => {
        populateDropdown(searchInputEl.value, categoryFilterEl ? categoryFilterEl.value : "All Molecules");
      });
    }

    if (categoryFilterEl) {
      categoryFilterEl.addEventListener("change", () => {
        populateDropdown(searchInputEl ? searchInputEl.value : "", categoryFilterEl.value);
      });
    }

    selectEl.addEventListener("change", () => {
      state.selectedKey = selectEl.value;
      if (state.selectedKey) {
        applySelectedExample(true);
      } else {
        renderAll();
      }
    });

    loadBtn.addEventListener("click", () => {
      state.selectedKey = selectEl.value;
      applySelectedExample(true);
    });

    textareaEl.addEventListener("input", () => {
      state.smiles = textareaEl.value;
      const selected = getSelectedExample();
      if (selected && state.smiles.trim() !== selected.smiles) {
        state.selectedKey = "";
        selectEl.value = "";
      }
      if (state.libraryMolecule && state.smiles.trim() !== state.libraryMolecule.smiles) {
        state.libraryMolecule = null;
      }
      state.validation = null;
      resetViewerForPendingInput();
      renderAll();
    });

    clearBtn.addEventListener("click", () => {
      state.selectedKey = "";
      state.libraryMolecule = null;
      state.smiles = "";
      state.validation = null;
      if (searchInputEl) searchInputEl.value = "";
      if (categoryFilterEl) categoryFilterEl.value = "All Molecules";
      populateDropdown("", "All Molecules");
      selectEl.value = "";
      textareaEl.value = "";
      resetViewerForPendingInput();
      renderAll();
      textareaEl.focus();
    });

    if (detailCopySmilesBtn) {
      detailCopySmilesBtn.addEventListener("click", async () => {
        const currentSmiles = state.smiles.trim();
        if (!currentSmiles) return;
        try {
          await copyTextToClipboard(currentSmiles);
          detailCopySmilesBtn.textContent = "Copied SMILES";
          if (state.copyFeedbackTimer) clearTimeout(state.copyFeedbackTimer);
          state.copyFeedbackTimer = setTimeout(() => {
            detailCopySmilesBtn.textContent = "Copy SMILES";
          }, 1800);
        } catch (_) {
          detailCopySmilesBtn.textContent = "Copy failed";
        }
      });
    }

    checkBtn.addEventListener("click", handleParseAndRender);
    if (generateBtn) {
      generateBtn.addEventListener("click", handleParseAndRender);
    }

    if (mode3DBtn) {
      mode3DBtn.addEventListener("click", () => {
        state.viewerMode = "3d";
        renderViewerCanvas();
      });
    }
    if (mode2DBtn) {
      mode2DBtn.addEventListener("click", () => {
        state.viewerMode = "2d";
        renderViewerCanvas();
      });
    }
    if (labels3DBtn && viewer3D) {
      labels3DBtn.addEventListener("click", () => {
        state.show3DLabels = !state.show3DLabels;
        viewer3D.setShowLabels(state.show3DLabels);
        labels3DBtn.textContent = state.show3DLabels ? "Labels: On" : "Labels: Off";
      });
    }

    if (zoomInBtn) {
      zoomInBtn.addEventListener("click", () => {
        if (state.viewer.status !== "generated") return;
        state.viewer.zoom = Math.min(MAX_ZOOM, Number((state.viewer.zoom + ZOOM_STEP).toFixed(2)));
        renderViewerCanvas();
      });
    }

    if (zoomOutBtn) {
      zoomOutBtn.addEventListener("click", () => {
        if (state.viewer.status !== "generated") return;
        state.viewer.zoom = Math.max(MIN_ZOOM, Number((state.viewer.zoom - ZOOM_STEP).toFixed(2)));
        renderViewerCanvas();
      });
    }

    if (fitViewBtn) {
      fitViewBtn.addEventListener("click", () => {
        if (state.viewer.status !== "generated") return;
        if (state.viewerMode === "3d" && viewer3D) {
          viewer3D.resetView();
          state.viewer.zoom = 1;
        } else {
          state.viewer.zoom = computeFitScale();
          if (viewer2DCanvasEl) {
            viewer2DCanvasEl.scrollTop = 0;
            viewer2DCanvasEl.scrollLeft = 0;
          }
        }
        renderViewerCanvas();
      });
    }

    if (resetViewBtn) {
      resetViewBtn.addEventListener("click", () => {
        if (state.viewer.status !== "generated") return;
        state.viewer.zoom = 1;
        if (viewer3D) viewer3D.resetView();
        renderViewerCanvas();
        if (viewer2DCanvasEl) {
          viewer2DCanvasEl.scrollTop = 0;
          viewer2DCanvasEl.scrollLeft = 0;
        }
      });
    }

    if (downloadSvgBtn) {
      downloadSvgBtn.addEventListener("click", () => {
        if (state.viewer.status !== "generated" || !state.viewer.svg) return;
        const safeName = (state.viewer.submittedName || "molecule")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        const blob = new Blob([state.viewer.svg], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${safeName || "molecule"}-structure.svg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      });
    }

    window.MolecularInputBridge = {
      getSnapshot,
      parseAndRenderCurrent: handleParseAndRender,
      focusInput: function () {
        textareaEl.focus();
      },
    };

    // Prefill from Molecule Library (?molecule=<id>)
    const params = new URLSearchParams(window.location.search);
    const prefillId = params.get("molecule");
    if (prefillId && EXAMPLE_MAP.has(prefillId)) {
      const libMol = EXAMPLE_MAP.get(prefillId);
      state.selectedKey = libMol.key;
      selectEl.value = libMol.key;
      state.libraryMolecule = libMol;
      state.smiles = libMol.smiles;
      textareaEl.value = libMol.smiles;
      renderAll();
      handleParseAndRender();
      return;
    }

    // Restore across navigation
    const saved = readSavedInputState();
    if (saved && typeof saved.smiles === "string" && saved.smiles.length > 0) {
      state.selectedKey = saved.selectedKey && EXAMPLE_MAP.has(saved.selectedKey) ? saved.selectedKey : "";
      selectEl.value = state.selectedKey;
      state.libraryMolecule = saved.libraryMolecule || null;
      state.smiles = saved.smiles;
      textareaEl.value = saved.smiles;
      resetViewerForPendingInput();
      renderAll();
      if (saved.smiles.trim().length > 0 && saved.smiles.trim().length <= MAX_SMILES_LENGTH) {
        handleParseAndRender();
      }
      return;
    }

    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMoleculeInputWorkspace);
  } else {
    initMoleculeInputWorkspace();
  }
})();
