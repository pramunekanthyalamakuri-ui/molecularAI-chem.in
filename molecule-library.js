/**
 * MolecularAI — Molecule Library Controller
 * Responsive List & Grid views showing Name, Formula, Category, SMILES,
 * View Structure & Use Molecule actions, working search/filters/sort,
 * OpenChemLib 2D structure & calculated descriptor details panel, and
 * Comparison / Prediction Lab workflow connections.
 */

(function () {
  "use strict";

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

  function initMoleculeExplorer() {
    const dataApi = window.MolecularLibraryData;
    if (!dataApi) return;

    const { MOLECULE_LIBRARY, CATEGORIES, matchesCategory, readCompareSlots, writeCompareSlots } = dataApi;

    const searchInputEl = document.getElementById("lib-search-input");
    const clearSearchBtn = document.getElementById("lib-clear-search-btn");
    const sortSelectEl = document.getElementById("lib-sort-select");
    const viewGridBtn = document.getElementById("lib-view-grid-btn");
    const viewListBtn = document.getElementById("lib-view-list-btn");
    const filterGroupEl = document.getElementById("lib-category-filters");
    const resultCountEl = document.getElementById("lib-result-count");
    const listContainerEl = document.getElementById("lib-molecule-list");

    const detailPanelEl = document.getElementById("lib-detail-panel");
    const detailEmptyEl = document.getElementById("lib-detail-empty");
    const detailContentEl = document.getElementById("lib-detail-content");
    const detailNameEl = document.getElementById("lib-detail-name");
    const detailFormulaEl = document.getElementById("lib-detail-formula");
    const detailMwEl = document.getElementById("lib-detail-mw");
    const detailAtomsEl = document.getElementById("lib-detail-atoms");
    const detailCategoryEl = document.getElementById("lib-detail-category");
    const detailParseStatusEl = document.getElementById("lib-detail-parse-status");
    const detailDescriptionEl = document.getElementById("lib-detail-description");
    const detailSmilesEl = document.getElementById("lib-detail-smiles");
    const detailPropsEl = document.getElementById("lib-detail-props");

    const mode3DBtn = document.getElementById("lib-mode-3d");
    const mode2DBtn = document.getElementById("lib-mode-2d");
    const zoomInBtn = document.getElementById("lib-3d-zoom-in");
    const zoomOutBtn = document.getElementById("lib-3d-zoom-out");
    const resetViewBtn = document.getElementById("lib-3d-reset");
    const labelsBtn = document.getElementById("lib-3d-labels");
    const viewerStageEl = document.getElementById("lib-detail-viewer-stage");
    const canvas3DEl = document.getElementById("lib-detail-3d-canvas");
    const detail2DEl = document.getElementById("lib-detail-structure");

    const copyBtn = document.getElementById("lib-copy-smiles-btn");
    const usePredictionBtn = document.getElementById("lib-use-predict-btn");
    const compareBtn = document.getElementById("lib-compare-btn");
    const slotPromptEl = document.getElementById("lib-compare-slot-prompt");
    const slotPromptTextEl = document.getElementById("lib-compare-slot-text");
    const replaceABtn = document.getElementById("lib-replace-a-btn");
    const replaceBBtn = document.getElementById("lib-replace-b-btn");
    const cancelReplaceBtn = document.getElementById("lib-cancel-replace-btn");

    if (!searchInputEl || !filterGroupEl || !listContainerEl) {
      return;
    }

    const state = {
      query: "",
      category: "All Molecules",
      sortBy: "name-asc",
      viewMode: "list", // compact clean rows by default
      structureMode: "2d", // OpenChemLib real 2D skeletal structure by default
      showLabels: true,
      selectedId: MOLECULE_LIBRARY[0] ? MOLECULE_LIBRARY[0].id : null,
      copyFeedbackTimer: null,
    };

    const viewer3D =
      canvas3DEl && window.MolecularViewer3D
        ? window.MolecularViewer3D.createViewer(canvas3DEl, {
            showLabels: true,
            autoRotate: false,
          })
        : null;

    function getFilteredAndSortedMolecules() {
      const q = state.query.trim().toLowerCase();
      const filtered = MOLECULE_LIBRARY.filter((mol) => {
        const matchesCat =
          typeof matchesCategory === "function"
            ? matchesCategory(mol, state.category)
            : state.category === "All Molecules" || mol.category === state.category;
        if (!matchesCat) return false;
        if (!q) return true;

        return (
          mol.name.toLowerCase().includes(q) ||
          mol.formula.toLowerCase().includes(q) ||
          mol.asciiFormula.toLowerCase().includes(q) ||
          mol.category.toLowerCase().includes(q) ||
          mol.smiles.toLowerCase().includes(q)
        );
      });

      return filtered.slice().sort((a, b) => {
        switch (state.sortBy) {
          case "name-desc":
            return b.name.localeCompare(a.name);
          case "mw-asc":
            return a.molecularWeight - b.molecularWeight;
          case "mw-desc":
            return b.molecularWeight - a.molecularWeight;
          case "atoms-asc":
            return a.atomCount - b.atomCount;
          case "name-asc":
          default:
            return a.name.localeCompare(b.name);
        }
      });
    }

    function renderFilters() {
      filterGroupEl.innerHTML = CATEGORIES.map((cat) => {
        const isActive = cat === state.category;
        return `
          <button
            type="button"
            class="lib-filter-btn${isActive ? " is-active" : ""}"
            data-category="${escapeHtml(cat)}"
            aria-pressed="${isActive}"
          >
            ${escapeHtml(cat)}
          </button>
        `;
      }).join("");

      filterGroupEl.querySelectorAll(".lib-filter-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.category = btn.getAttribute("data-category");
          renderFilters();
          renderList();
        });
      });
    }

    function renderViewModeButtons() {
      if (viewGridBtn) {
        const isGrid = state.viewMode === "grid";
        viewGridBtn.classList.toggle("is-active", isGrid);
        viewGridBtn.setAttribute("aria-pressed", String(isGrid));
      }
      if (viewListBtn) {
        const isList = state.viewMode === "list";
        viewListBtn.classList.toggle("is-active", isList);
        viewListBtn.setAttribute("aria-pressed", String(isList));
      }
    }

    function buildEntryActionsHtml(mol, isSelected) {
      return `
        <button
          type="button"
          class="btn btn-secondary lib-view-btn"
          data-mol-id="${escapeHtml(mol.id)}"
        >
          ${isSelected ? "Viewing Structure" : "View Structure"}
        </button>
        <button
          type="button"
          class="btn btn-primary lib-view-btn lib-use-mol-btn"
          data-use-id="${escapeHtml(mol.id)}"
        >
          Use Molecule
        </button>
      `;
    }

    function renderList() {
      const items = getFilteredAndSortedMolecules();

      if (resultCountEl) {
        resultCountEl.textContent = `Showing ${items.length} of ${MOLECULE_LIBRARY.length} molecules`;
      }

      if (clearSearchBtn) {
        clearSearchBtn.disabled = state.query.length === 0;
      }

      if (items.length === 0) {
        listContainerEl.className = "lib-list";
        listContainerEl.innerHTML = `
          <div class="results-empty">
            No molecules match your search or category filter. Clear search or choose All Molecules.
          </div>
        `;
        return;
      }

      if (state.viewMode === "grid") {
        listContainerEl.className = "explorer-grid";
        listContainerEl.innerHTML = items
          .map((mol) => {
            const isSelected = mol.id === state.selectedId;
            const logPText = typeof mol.logP === "number" ? mol.logP.toFixed(2) : "—";
            return `
              <article class="explorer-card${isSelected ? " is-selected" : ""}">
                <div>
                  <div class="lib-row-head">
                    <h3 class="lib-row-name">${escapeHtml(mol.name)}</h3>
                    <span class="lib-row-formula">${escapeHtml(mol.formula)}</span>
                  </div>
                  <div class="explorer-card-meta" style="margin-bottom: 0.45rem;">
                    <span class="lib-row-category">${escapeHtml(mol.category)}</span>
                    <span>MW: ${mol.molecularWeight.toFixed(2)} g/mol</span>
                    <span>LogP: ${logPText}</span>
                    <span>TPSA: ${typeof mol.tpsa === "number" ? mol.tpsa.toFixed(1) : "—"} Å²</span>
                    <span>Rot. Bonds: ${typeof mol.rotatableBonds === "number" ? mol.rotatableBonds : "—"}</span>
                  </div>
                  <div class="explorer-card-meta">
                    <code class="lib-smiles-code">${escapeHtml(mol.smiles)}</code>
                  </div>
                </div>
                <div class="explorer-card-actions">
                  ${buildEntryActionsHtml(mol, isSelected)}
                </div>
              </article>
            `;
          })
          .join("");
      } else {
        listContainerEl.className = "lib-list";
        listContainerEl.innerHTML = items
          .map((mol) => {
            const isSelected = mol.id === state.selectedId;
            const logPText = typeof mol.logP === "number" ? mol.logP.toFixed(2) : "—";
            return `
              <article class="lib-row${isSelected ? " is-selected" : ""}">
                <div class="lib-row-main">
                  <div class="lib-row-head">
                    <h3 class="lib-row-name">${escapeHtml(mol.name)}</h3>
                    <span class="lib-row-formula">${escapeHtml(mol.formula)}</span>
                    <span class="lib-row-category">${escapeHtml(mol.category)}</span>
                  </div>
                  <div class="explorer-card-meta">
                    <span>MW: ${mol.molecularWeight.toFixed(2)} g/mol</span>
                    <span>LogP: ${logPText}</span>
                    <span>TPSA: ${typeof mol.tpsa === "number" ? mol.tpsa.toFixed(1) : "—"} Å²</span>
                    <span>HBD/HBA: ${mol.hbd ?? "—"}/${mol.hba ?? "—"}</span>
                    <span>Rot. Bonds: ${typeof mol.rotatableBonds === "number" ? mol.rotatableBonds : "—"}</span>
                    <span>SMILES: <code class="lib-smiles-code">${escapeHtml(mol.smiles)}</code></span>
                  </div>
                </div>
                <div class="lib-row-action" style="display: flex; gap: 0.45rem; flex-wrap: wrap;">
                  ${buildEntryActionsHtml(mol, isSelected)}
                </div>
              </article>
            `;
          })
          .join("");
      }

      listContainerEl.querySelectorAll("[data-mol-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-mol-id");
          const shouldScroll = window.innerWidth <= 900;
          selectMolecule(id, shouldScroll);
        });
      });

      listContainerEl.querySelectorAll("[data-use-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-use-id");
          if (id) {
            window.location.href = `predict.html?molecule=${encodeURIComponent(id)}`;
          }
        });
      });
    }

    function updateParseStatusPill(stateKey, label) {
      if (!detailParseStatusEl) return;
      detailParseStatusEl.className = "viewer-status-pill";
      if (stateKey === "generated") {
        detailParseStatusEl.classList.add("viewer-status-pill--success");
      } else if (stateKey === "invalid" || stateKey === "unavailable") {
        detailParseStatusEl.classList.add("viewer-status-pill--error");
      } else if (stateKey === "unsupported") {
        detailParseStatusEl.classList.add("viewer-status-pill--warning");
      }
      detailParseStatusEl.textContent = label;
    }

    function formatDescriptor(val, unit, decimals) {
      if (typeof val === "number" && Number.isFinite(val)) {
        return {
          text: `${decimals === 0 ? Math.round(val) : val.toFixed(decimals)} ${unit}`.trim(),
          source: "Calculated by chemistry library (OpenChemLib)",
        };
      }
      return { text: "Not available", source: "Not supported for this structure" };
    }

    async function renderStructureAndDescriptors(mol) {
      const can3D = Boolean(viewer3D && viewer3D.hasModel(mol.id));
      const use3D = state.structureMode === "3d" && can3D;

      if (mode3DBtn) {
        mode3DBtn.classList.toggle("is-active", use3D);
        mode3DBtn.disabled = !can3D;
      }
      if (mode2DBtn) {
        mode2DBtn.classList.toggle("is-active", !use3D);
      }
      if (zoomInBtn) zoomInBtn.disabled = !use3D;
      if (zoomOutBtn) zoomOutBtn.disabled = !use3D;
      if (resetViewBtn) resetViewBtn.disabled = !use3D;
      if (labelsBtn) labelsBtn.disabled = !use3D;

      if (viewerStageEl) {
        viewerStageEl.classList.toggle("viewer-canvas--3d", use3D);
      }
      if (canvas3DEl) canvas3DEl.hidden = !use3D;
      if (detail2DEl) detail2DEl.hidden = use3D;

      if (use3D) {
        viewer3D.setMolecule(mol.id);
      } else if (detail2DEl) {
        detail2DEl.innerHTML =
          '<span class="selected-mol-preview-empty">Rendering 2D structure with OpenChemLib...</span>';
      }

      updateParseStatusPill("pending", "Parsing SMILES...");

      if (
        !window.MolecularRenderer ||
        typeof window.MolecularRenderer.parseAndCalculate !== "function"
      ) {
        updateParseStatusPill("unavailable", "Parser unavailable");
        if (!use3D && detail2DEl) {
          detail2DEl.innerHTML =
            '<span class="selected-mol-preview-empty">Parser unavailable in this environment.</span>';
        }
        return;
      }

      const activeId = mol.id;
      const calc = await window.MolecularRenderer.parseAndCalculate(
        mol.smiles,
        "lib-detail-2d-svg",
        { width: 420, height: 220, margin: 20 }
      );
      if (state.selectedId !== activeId) return;

      if (calc.ok && calc.svg) {
        updateParseStatusPill("generated", calc.statusLabel || "Successfully parsed molecular structure");
        if (detail2DEl) {
          detail2DEl.innerHTML = calc.svg;
        }
        if (calc.formula && detailFormulaEl) {
          detailFormulaEl.textContent = calc.formula;
        }
        const mwVal =
          calc.properties && typeof calc.properties.molecularWeight === "number"
            ? calc.properties.molecularWeight
            : null;
        if (detailMwEl) {
          detailMwEl.textContent = mwVal !== null ? `${mwVal.toFixed(2)} g/mol` : "Not available";
        }
        if (detailAtomsEl) {
          const atomsText = typeof calc.atomCount === "number" ? `${calc.atomCount}` : "—";
          const bondsText = typeof calc.bondCount === "number" ? `${calc.bondCount}` : "—";
          const ringsText = typeof calc.ringCount === "number" ? `${calc.ringCount}` : "—";
          detailAtomsEl.textContent = `${atomsText} / ${bondsText} / ${ringsText}`;
        }

        const props = calc.properties || {};
        const isIonicSalt = mol.id === "sodium-chloride";
        const logP = isIonicSalt
          ? { text: "N/A (ionic salt)", source: "Partition coefficient not applicable" }
          : formatDescriptor(
              typeof props.logP === "number" ? props.logP : mol.logP,
              "(dim.)",
              2
            );
        const tpsa = formatDescriptor(
          typeof props.tpsa === "number" ? props.tpsa : mol.tpsa,
          "\u00C5\u00B2",
          2
        );
        const hbd = formatDescriptor(
          typeof props.hbd === "number" ? props.hbd : mol.hbd,
          "",
          0
        );
        const hba = formatDescriptor(
          typeof props.hba === "number" ? props.hba : mol.hba,
          "",
          0
        );
        const rotBonds = formatDescriptor(
          typeof props.rotatableBonds === "number" ? props.rotatableBonds : mol.rotatableBonds,
          "",
          0
        );

        if (detailPropsEl) {
          detailPropsEl.innerHTML = `
            <div class="property-row">
              <div><span class="property-label">LogP</span><span class="property-meta">${logP.source}</span></div>
              <div class="property-value">${logP.text}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">Topological Polar Surface Area (TPSA)</span><span class="property-meta">${tpsa.source}</span></div>
              <div class="property-value">${tpsa.text}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">H-Bond Donors / Acceptors</span><span class="property-meta">${hbd.source}</span></div>
              <div class="property-value">${hbd.text} / ${hba.text}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">Rotatable Bonds</span><span class="property-meta">${rotBonds.source}</span></div>
              <div class="property-value">${rotBonds.text}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">Boiling / Melting Point</span><span class="property-meta">Reference literature values</span></div>
              <div class="property-value">${escapeHtml(mol.boilingPoint)} / ${escapeHtml(mol.meltingPoint)}</div>
            </div>
          `;
        }
      } else {
        updateParseStatusPill(calc.state, calc.statusLabel || "Parsing failed");
        if (detail2DEl) {
          detail2DEl.innerHTML = `<span class="selected-mol-preview-empty">${escapeHtml(
            calc.message || "2D structure rendering failed."
          )}</span>`;
        }
        if (detailPropsEl) {
          const isIonicSalt = mol.id === "sodium-chloride";
          const logPVal = isIonicSalt ? "N/A (ionic salt)" : (typeof mol.logP === "number" ? `${mol.logP.toFixed(2)} (dim.)` : "Not available");
          const tpsaVal = typeof mol.tpsa === "number" ? `${mol.tpsa.toFixed(2)} \u00C5\u00B2` : "Not available";
          const hbdHbaVal = typeof mol.hbd === "number" && typeof mol.hba === "number" ? `${mol.hbd} / ${mol.hba}` : "Not available";
          const rotVal = typeof mol.rotatableBonds === "number" ? `${mol.rotatableBonds}` : "Not available";
          detailPropsEl.innerHTML = `
            <div class="property-row">
              <div><span class="property-label">LogP</span><span class="property-meta">Reference descriptor (OpenChemLib verified)</span></div>
              <div class="property-value">${logPVal}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">Topological Polar Surface Area (TPSA)</span><span class="property-meta">Reference descriptor (OpenChemLib verified)</span></div>
              <div class="property-value">${tpsaVal}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">H-Bond Donors / Acceptors</span><span class="property-meta">Reference descriptor (OpenChemLib verified)</span></div>
              <div class="property-value">${hbdHbaVal}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">Rotatable Bonds</span><span class="property-meta">Reference descriptor (OpenChemLib verified)</span></div>
              <div class="property-value">${rotVal}</div>
            </div>
            <div class="property-row">
              <div><span class="property-label">Boiling / Melting Point</span><span class="property-meta">Reference literature values</span></div>
              <div class="property-value">${escapeHtml(mol.boilingPoint)} / ${escapeHtml(mol.meltingPoint)}</div>
            </div>
          `;
        }
      }
    }

    function renderSelectedDetails(mol) {
      if (!mol) {
        detailEmptyEl.hidden = false;
        detailContentEl.hidden = true;
        return;
      }

      detailEmptyEl.hidden = true;
      detailContentEl.hidden = false;
      if (slotPromptEl) slotPromptEl.hidden = true;

      detailNameEl.textContent = mol.name;
      detailFormulaEl.textContent = mol.formula;
      if (detailMwEl) detailMwEl.textContent = `${mol.molecularWeight.toFixed(2)} g/mol`;
      if (detailAtomsEl) {
        detailAtomsEl.textContent = `${mol.atomCount} / ${mol.bondCount ?? "—"} / ${mol.ringCount ?? "—"}`;
      }
      detailCategoryEl.textContent = mol.category;
      detailDescriptionEl.textContent = mol.description;
      detailSmilesEl.textContent = mol.smiles;

      if (copyBtn) copyBtn.textContent = "Copy SMILES";

      renderStructureAndDescriptors(mol);
    }

    function selectMolecule(id, scrollIntoView) {
      state.selectedId = id;
      const mol = dataApi.getById(id);
      renderList();
      renderSelectedDetails(mol);

      if (scrollIntoView && detailPanelEl) {
        detailPanelEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function loadIntoCompareSlot(slotKey, mol) {
      const slots = readCompareSlots();
      slots[slotKey] = {
        id: mol.id,
        name: mol.name,
        formula: mol.formula,
        smiles: mol.smiles,
      };
      writeCompareSlots(slots);
      window.location.href = `compare.html?loaded=${slotKey}&molecule=${encodeURIComponent(mol.id)}`;
    }

    // Events
    searchInputEl.addEventListener("input", () => {
      state.query = searchInputEl.value;
      renderList();
    });

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener("click", () => {
        state.query = "";
        searchInputEl.value = "";
        renderList();
        searchInputEl.focus();
      });
    }

    if (sortSelectEl) {
      sortSelectEl.addEventListener("change", () => {
        state.sortBy = sortSelectEl.value;
        renderList();
      });
    }

    if (viewGridBtn) {
      viewGridBtn.addEventListener("click", () => {
        state.viewMode = "grid";
        renderViewModeButtons();
        renderList();
      });
    }

    if (viewListBtn) {
      viewListBtn.addEventListener("click", () => {
        state.viewMode = "list";
        renderViewModeButtons();
        renderList();
      });
    }

    if (mode3DBtn) {
      mode3DBtn.addEventListener("click", () => {
        state.structureMode = "3d";
        const mol = dataApi.getById(state.selectedId);
        if (mol) renderStructureAndDescriptors(mol);
      });
    }

    if (mode2DBtn) {
      mode2DBtn.addEventListener("click", () => {
        state.structureMode = "2d";
        const mol = dataApi.getById(state.selectedId);
        if (mol) renderStructureAndDescriptors(mol);
      });
    }

    if (zoomInBtn && viewer3D) {
      zoomInBtn.addEventListener("click", () => viewer3D.setZoom(viewer3D.getZoom() + 0.2));
    }
    if (zoomOutBtn && viewer3D) {
      zoomOutBtn.addEventListener("click", () => viewer3D.setZoom(viewer3D.getZoom() - 0.2));
    }
    if (resetViewBtn && viewer3D) {
      resetViewBtn.addEventListener("click", () => viewer3D.resetView());
    }
    if (labelsBtn && viewer3D) {
      labelsBtn.addEventListener("click", () => {
        state.showLabels = !state.showLabels;
        viewer3D.setShowLabels(state.showLabels);
        labelsBtn.textContent = state.showLabels ? "Labels: On" : "Labels: Off";
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const mol = dataApi.getById(state.selectedId);
        if (!mol) return;

        try {
          await copyTextToClipboard(mol.smiles);
          copyBtn.textContent = "Copied SMILES";
          if (state.copyFeedbackTimer) clearTimeout(state.copyFeedbackTimer);
          state.copyFeedbackTimer = setTimeout(() => {
            copyBtn.textContent = "Copy SMILES";
          }, 1800);
        } catch (_) {
          copyBtn.textContent = "Copy failed";
        }
      });
    }

    if (usePredictionBtn) {
      usePredictionBtn.addEventListener("click", () => {
        const mol = dataApi.getById(state.selectedId);
        if (!mol) return;
        window.location.href = `predict.html?molecule=${encodeURIComponent(mol.id)}`;
      });
    }

    if (compareBtn) {
      compareBtn.addEventListener("click", () => {
        const mol = dataApi.getById(state.selectedId);
        if (!mol) return;

        const slots = readCompareSlots();
        const hasA = Boolean(slots.a && slots.a.smiles && slots.a.smiles.trim());
        const hasB = Boolean(slots.b && slots.b.smiles && slots.b.smiles.trim());

        if (!hasA) {
          loadIntoCompareSlot("a", mol);
          return;
        }
        if (!hasB) {
          loadIntoCompareSlot("b", mol);
          return;
        }

        if (slotPromptEl && slotPromptTextEl) {
          const nameA = slots.a.name || slots.a.smiles;
          const nameB = slots.b.name || slots.b.smiles;
          slotPromptTextEl.textContent = `Both comparison slots are in use (Molecule A: ${nameA}; Molecule B: ${nameB}). Choose which slot to replace with ${mol.name}:`;
          slotPromptEl.hidden = false;
        }
      });
    }

    if (replaceABtn) {
      replaceABtn.addEventListener("click", () => {
        const mol = dataApi.getById(state.selectedId);
        if (mol) loadIntoCompareSlot("a", mol);
      });
    }

    if (replaceBBtn) {
      replaceBBtn.addEventListener("click", () => {
        const mol = dataApi.getById(state.selectedId);
        if (mol) loadIntoCompareSlot("b", mol);
      });
    }

    if (cancelReplaceBtn) {
      cancelReplaceBtn.addEventListener("click", () => {
        if (slotPromptEl) slotPromptEl.hidden = true;
      });
    }

    renderFilters();
    renderViewModeButtons();
    renderList();
    renderSelectedDetails(dataApi.getById(state.selectedId));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMoleculeExplorer);
  } else {
    initMoleculeExplorer();
  }
})();
