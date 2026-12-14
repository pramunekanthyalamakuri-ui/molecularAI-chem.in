/**
 * MolecularAI — Scientific Dashboard Controller
 * Populates KPI counters with count-up animation, interactive 3D featured molecule viewer
 * (with 2D OpenChemLib fallback), category/property charts, and recent activity/history.
 */

(function () {
  "use strict";

  const FEATURED_IDS = ["caffeine", "aspirin", "glucose", "benzene", "ethanol", "water"];

  function animateCounter(el, targetValue, durationMs) {
    if (!el) return;
    const reducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || targetValue <= 0) {
      el.textContent = String(targetValue);
      return;
    }

    const start = performance.now();
    function frame(now) {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = String(Math.round(targetValue * eased));
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        el.textContent = String(targetValue);
      }
    }
    requestAnimationFrame(frame);
  }

  function initDashboard() {
    const dataApi = window.MolecularLibraryData;
    if (!dataApi) return;

    const { MOLECULE_LIBRARY, CATEGORIES, SAMPLE_HISTORY_RECORDS, readPredictionHistory } = dataApi;

    const kpiMoleculesEl = document.getElementById("kpi-total-molecules");
    const kpiPredictionsEl = document.getElementById("kpi-total-predictions");
    const kpiPredictionsSubEl = document.getElementById("kpi-predictions-sub");
    const kpiAvgMwEl = document.getElementById("kpi-avg-mw");
    const kpiCategoriesEl = document.getElementById("kpi-total-categories");

    const featuredTabsEl = document.getElementById("dash-featured-tabs");
    const viewerCanvas3DEl = document.getElementById("dash-3d-canvas");
    const viewer2DContainerEl = document.getElementById("dash-2d-container");
    const mode3DBtn = document.getElementById("dash-mode-3d");
    const mode2DBtn = document.getElementById("dash-mode-2d");
    const zoomInBtn = document.getElementById("dash-3d-zoom-in");
    const zoomOutBtn = document.getElementById("dash-3d-zoom-out");
    const resetViewBtn = document.getElementById("dash-3d-reset");
    const toggleLabelsBtn = document.getElementById("dash-3d-labels");
    const toggleRotateBtn = document.getElementById("dash-3d-rotate");
    const viewerCaptionEl = document.getElementById("dash-viewer-caption");
    const featuredLinkEl = document.getElementById("dash-featured-predict-link");

    const categoryChartEl = document.getElementById("dash-category-chart");
    const mwChartEl = document.getElementById("dash-mw-chart");
    const recentActivityEl = document.getElementById("dash-recent-activity");

    if (!categoryChartEl || !mwChartEl) {
      return;
    }

    // 1. KPI Counters
    const userHistory = readPredictionHistory();
    const hasUserRuns = userHistory.length > 0;
    const displayedRuns = hasUserRuns ? userHistory : SAMPLE_HISTORY_RECORDS;

    const avgMw =
      MOLECULE_LIBRARY.reduce((acc, m) => acc + (m.molecularWeight || 0), 0) /
      MOLECULE_LIBRARY.length;

    if (kpiMoleculesEl) {
      animateCounter(kpiMoleculesEl, MOLECULE_LIBRARY.length, 480);
    }
    animateCounter(kpiPredictionsEl, hasUserRuns ? userHistory.length : SAMPLE_HISTORY_RECORDS.length, 480);
    animateCounter(kpiCategoriesEl, CATEGORIES.length - 1, 420);

    if (kpiPredictionsSubEl) {
      kpiPredictionsSubEl.textContent = hasUserRuns
        ? "Logged runs in Prediction Lab"
        : "Illustrative sample runs (run Prediction Lab to log)";
    }

    if (kpiAvgMwEl) {
      kpiAvgMwEl.textContent = `${avgMw.toFixed(1)} g/mol`;
    }

    // 2. Category Distribution Chart (percentage share on homepage, no molecule counts shown)
    const totalCount = Math.max(MOLECULE_LIBRARY.length, 1);
    const catCounts = CATEGORIES.filter((c) => c !== "All Molecules").map((cat) => {
      const count = MOLECULE_LIBRARY.filter((m) => m.category === cat).length;
      const sharePct = Math.round((count / totalCount) * 100);
      return { label: cat, count, sharePct };
    });
    const maxCatCount = Math.max(...catCounts.map((c) => c.count), 1);

    categoryChartEl.innerHTML = catCounts
      .map((item) => {
        const pct = Math.max(8, (item.count / maxCatCount) * 100);
        return `
          <div class="dash-bar-row">
            <span class="dash-bar-label">${item.label}</span>
            <div class="dash-bar-track" aria-hidden="true">
              <div class="dash-bar-fill chart-bar-animate" style="width: ${pct.toFixed(1)}%;"></div>
            </div>
            <span class="dash-bar-val">${item.sharePct}% share</span>
          </div>
        `;
      })
      .join("");

    // 3. Molecular Weight Reference Chart (Selected Representative Molecules)
    const repIds = ["water", "ethanol", "benzene", "aspirin", "caffeine", "curcumin"];
    const repMols = repIds
      .map((id) => dataApi.getById(id))
      .filter(Boolean);
    const maxMw = Math.max(...repMols.map((m) => m.molecularWeight), 1);

    mwChartEl.innerHTML = repMols
      .map((mol) => {
        const pct = Math.max(4, (mol.molecularWeight / maxMw) * 100);
        return `
          <div class="dash-bar-row">
            <span class="dash-bar-label">${mol.name} (${mol.formula})</span>
            <div class="dash-bar-track" aria-hidden="true">
              <div class="dash-bar-fill chart-bar-animate" style="width: ${pct.toFixed(1)}%; background-color: var(--accent-blue);"></div>
            </div>
            <span class="dash-bar-val">${mol.molecularWeight.toFixed(2)} g/mol</span>
          </div>
        `;
      })
      .join("");

    // 4. Recent Activity / Prediction History Preview
    if (recentActivityEl) {
      recentActivityEl.innerHTML = displayedRuns
        .slice(0, 5)
        .map((entry) => {
          const mwVal =
            entry.properties && entry.properties.molecularWeight
              ? `${entry.properties.molecularWeight.value} ${entry.properties.molecularWeight.unit}`
              : "MW not recorded";
          return `
            <li class="activity-item">
              <div>
                <span class="activity-title">${entry.moleculeName}</span>
                <span class="activity-meta" style="display: block;">${entry.smiles}</span>
              </div>
              <div style="text-align: right;">
                <span class="dash-num-value" style="font-size: 0.84rem; display: block;">${mwVal}</span>
                <span class="activity-meta">${entry.source || entry.timestamp}</span>
              </div>
            </li>
          `;
        })
        .join("");
    }

    // 5. Interactive 3D / 2D Featured Molecule Viewer
    let currentFeaturedId = "caffeine";
    let viewMode = "3d";
    let showLabels = true;
    let autoRotate = true;

    const viewer3D =
      viewerCanvas3DEl && window.MolecularViewer3D
        ? window.MolecularViewer3D.createViewer(viewerCanvas3DEl, {
            showLabels: true,
            autoRotate: true,
          })
        : null;

    function renderFeaturedTabs() {
      if (!featuredTabsEl) return;
      featuredTabsEl.innerHTML = FEATURED_IDS.map((id) => {
        const mol = dataApi.getById(id);
        if (!mol) return "";
        const active = id === currentFeaturedId ? " is-active" : "";
        return `<button type="button" class="featured-mol-btn${active}" data-mol-id="${id}">${mol.name}</button>`;
      }).join("");

      featuredTabsEl.querySelectorAll(".featured-mol-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          currentFeaturedId = btn.getAttribute("data-mol-id");
          renderFeaturedTabs();
          updateFeaturedViewer();
        });
      });
    }

    async function updateFeaturedViewer() {
      const mol = dataApi.getById(currentFeaturedId);
      if (!mol) return;

      if (viewerCaptionEl) {
        viewerCaptionEl.textContent = `${mol.name} (${mol.formula}) \u00B7 MW: ${mol.molecularWeight.toFixed(2)} g/mol \u00B7 ${mol.atomCount} atoms`;
      }

      if (featuredLinkEl) {
        featuredLinkEl.href = `predict.html?molecule=${encodeURIComponent(mol.id)}`;
      }

      const can3D = Boolean(viewer3D && viewer3D.hasModel(mol.id));
      const use3D = viewMode === "3d" && can3D;

      if (mode3DBtn) mode3DBtn.classList.toggle("is-active", use3D);
      if (mode2DBtn) mode2DBtn.classList.toggle("is-active", !use3D);

      if (viewerCanvas3DEl) viewerCanvas3DEl.hidden = !use3D;
      if (viewer2DContainerEl) viewer2DContainerEl.hidden = use3D;

      if (use3D) {
        viewer3D.setMolecule(mol.id);
      } else if (viewer2DContainerEl) {
        viewer2DContainerEl.innerHTML =
          '<span class="selected-mol-preview-empty">Rendering 2D fallback structure...</span>';
        if (window.MolecularRenderer && typeof window.MolecularRenderer.parseAndRenderSmiles === "function") {
          const res = await window.MolecularRenderer.parseAndRenderSmiles(mol.smiles);
          if (res.ok && res.svg) {
            viewer2DContainerEl.innerHTML = res.svg;
          } else {
            viewer2DContainerEl.innerHTML =
              '<span class="selected-mol-preview-empty">2D fallback unavailable offline.</span>';
          }
        }
      }
    }

    if (mode3DBtn) {
      mode3DBtn.addEventListener("click", () => {
        viewMode = "3d";
        updateFeaturedViewer();
      });
    }

    if (mode2DBtn) {
      mode2DBtn.addEventListener("click", () => {
        viewMode = "2d";
        updateFeaturedViewer();
      });
    }

    if (zoomInBtn && viewer3D) {
      zoomInBtn.addEventListener("click", () => {
        viewer3D.setZoom(viewer3D.getZoom() + 0.2);
      });
    }

    if (zoomOutBtn && viewer3D) {
      zoomOutBtn.addEventListener("click", () => {
        viewer3D.setZoom(viewer3D.getZoom() - 0.2);
      });
    }

    if (resetViewBtn && viewer3D) {
      resetViewBtn.addEventListener("click", () => {
        viewer3D.resetView();
      });
    }

    if (toggleLabelsBtn && viewer3D) {
      toggleLabelsBtn.addEventListener("click", () => {
        showLabels = !showLabels;
        viewer3D.setShowLabels(showLabels);
        toggleLabelsBtn.textContent = showLabels ? "Labels: On" : "Labels: Off";
      });
    }

    if (toggleRotateBtn && viewer3D) {
      toggleRotateBtn.addEventListener("click", () => {
        autoRotate = !autoRotate;
        viewer3D.setAutoRotate(autoRotate);
        toggleRotateBtn.textContent = autoRotate ? "Auto-Rotate: On" : "Auto-Rotate: Off";
      });
    }

    renderFeaturedTabs();
    updateFeaturedViewer();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDashboard);
  } else {
    initDashboard();
  }
})();
