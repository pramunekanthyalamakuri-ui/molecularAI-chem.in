/**
 * MolecularAI — Phase 6 Molecular Analysis Results Dashboard
 * Connects to Phase 3–5 state via PredictionStateBridge and molecularai:predictionchange.
 * Supports real computed/predicted property values when an engine is connected,
 * while displaying honest empty/demo states and CSV export without fabricated data.
 */

(function () {
  "use strict";

  function escapeCsvCell(value) {
    const str = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function resolveOperationStatus(snapshot) {
    const { molecule, results } = snapshot;
    if (!molecule || !molecule.smiles) {
      return {
        label: "Not Available",
        variant: "muted",
        detail: "No molecule entered",
        mode: snapshot.modeLabel || "Demo Interface \u2014 Prediction Engine Not Connected",
      };
    }

    if (results && Array.isArray(results.computedRecords) && results.computedRecords.length > 0) {
      const hasModel = results.computedRecords.some((r) => r.status === "Predicted by trained model");
      const hasLibCalc = results.computedRecords.some((r) => r.status === "Calculated by chemistry library");
      return {
        label: hasModel
          ? "Predicted by trained model"
          : hasLibCalc
            ? "Calculated by chemistry library"
            : "Demo interface",
        variant: hasModel || hasLibCalc ? "success" : "demo",
        detail: hasModel
          ? "Trained model inference completed"
          : hasLibCalc
            ? "Descriptor calculations completed via OpenChemLib"
            : "Demo reference lookup completed",
        mode: results.modeLabel || snapshot.modeLabel,
      };
    }

    if (results) {
      return {
        label: "Demo interface",
        variant: "demo",
        detail: "Demo interface (no calculations run)",
        mode: snapshot.modeLabel || "Demo interface \u2014 Trained ML model not connected",
      };
    }

    return {
      label: "Not Available",
      variant: "muted",
      detail: "Awaiting prediction run",
      mode: snapshot.modeLabel || "Demo Interface \u2014 Prediction Engine Not Connected",
    };
  }

  function groupNumericRecordsByUnit(records) {
    const groups = new Map();
    records.forEach((record) => {
      if (typeof record.value !== "number" || !Number.isFinite(record.value)) {
        return;
      }
      const unitKey = record.unit || "Value";
      if (!groups.has(unitKey)) {
        groups.set(unitKey, []);
      }
      groups.get(unitKey).push(record);
    });
    return groups;
  }

  function initResultsDashboard() {
    const summaryNameEl = document.getElementById("dash-mol-name");
    const summarySmilesEl = document.getElementById("dash-mol-smiles");
    const summaryPreviewEl = document.getElementById("dash-mol-preview");
    const summaryStatusBadgeEl = document.getElementById("dash-status-badge");
    const summaryStatusDetailEl = document.getElementById("dash-status-detail");
    const summaryModeEl = document.getElementById("dash-mode");

    const tableBodyEl = document.getElementById("dash-property-tbody");
    const chartContainerEl = document.getElementById("dash-chart-container");
    const notesContainerEl = document.getElementById("dash-notes-container");
    const reliabilityMethodEl = document.getElementById("dash-rel-method");
    const reliabilityValidationEl = document.getElementById("dash-rel-validation");
    const reliabilityConfidenceEl = document.getElementById("dash-rel-confidence");
    const reliabilitySourceEl = document.getElementById("dash-rel-source");
    const reliabilityNoticeEl = document.getElementById("dash-rel-notice");

    const exportBtn = document.getElementById("dash-export-btn");
    const exportHintEl = document.getElementById("dash-export-hint");

    if (!tableBodyEl || !chartContainerEl || !exportBtn) {
      return;
    }

    let latestSnapshot = {
      molecule: { smiles: "", moleculeName: "", svg: null },
      selectedProperties: [],
      modeLabel: "Demo Interface \u2014 Prediction Engine Not Connected",
      results: null,
    };

    function getRowsForDisplay(snapshot, opStatus) {
      const { results, selectedProperties } = snapshot;

      if (results && Array.isArray(results.computedRecords) && results.computedRecords.length > 0) {
        return results.computedRecords.map((rec) => ({
          name: rec.name,
          valueDisplay:
            typeof rec.value === "number"
              ? String(rec.value)
              : rec.displayText
                ? rec.displayText
                : "Unavailable",
          numericValue: typeof rec.value === "number" ? rec.value : null,
          unit: rec.unit || "\u2014",
          method: rec.method || "Computational method",
          status: rec.status || opStatus.label,
        }));
      }

      const activeProps =
        results && Array.isArray(results.properties) ? results.properties : selectedProperties || [];

      const methodText = results
        ? "Demo mode (engine not connected)"
        : "Not connected";

      return activeProps.map((prop) => ({
        name: prop.name,
        valueDisplay: "Not calculated",
        numericValue: null,
        unit: prop.unit || "\u2014",
        method: methodText,
        status: opStatus.label,
      }));
    }

    function renderSummary(snapshot, opStatus) {
      const { molecule } = snapshot;
      const hasMol = Boolean(molecule && molecule.smiles);

      if (summaryNameEl) {
        summaryNameEl.textContent = hasMol ? molecule.moleculeName || "Custom Molecule" : "None selected";
        summaryNameEl.className = hasMol ? "details-value" : "details-value details-value--muted";
      }

      if (summarySmilesEl) {
        summarySmilesEl.textContent = hasMol ? molecule.smiles : "\u2014";
        summarySmilesEl.className = hasMol
          ? "details-value details-value--mono"
          : "details-value details-value--mono details-value--muted";
      }

      if (summaryPreviewEl) {
        if (!hasMol) {
          summaryPreviewEl.innerHTML =
            '<span class="selected-mol-preview-empty">No molecule selected.</span>';
        } else if (molecule.svg) {
          summaryPreviewEl.innerHTML = molecule.svg;
        } else {
          summaryPreviewEl.innerHTML =
            '<span class="selected-mol-preview-empty">2D preview not generated.</span>';
        }
      }

      if (summaryStatusBadgeEl) {
        summaryStatusBadgeEl.textContent = opStatus.label;
        summaryStatusBadgeEl.className = "dash-status-badge";
        if (opStatus.variant === "success") {
          summaryStatusBadgeEl.classList.add("dash-status-badge--success");
        } else if (opStatus.variant === "demo") {
          summaryStatusBadgeEl.classList.add("dash-status-badge--demo");
        }
      }

      if (summaryStatusDetailEl) {
        summaryStatusDetailEl.textContent = opStatus.detail;
      }

      if (summaryModeEl) {
        summaryModeEl.textContent = opStatus.mode;
      }
    }

    function renderPropertyTable(rows, hasMol) {
      if (!hasMol) {
        tableBodyEl.innerHTML = `
          <tr>
            <td colspan="4" class="results-value-placeholder">
              No molecule selected. Enter a SMILES string and select properties above.
            </td>
          </tr>
        `;
        return;
      }

      if (rows.length === 0) {
        tableBodyEl.innerHTML = `
          <tr>
            <td colspan="4" class="results-value-placeholder">
              No supported properties selected. Choose one or more properties in the Property Prediction section.
            </td>
          </tr>
        `;
        return;
      }

      tableBodyEl.innerHTML = rows
        .map(
          (row) => `
          <tr>
            <td><strong>${row.name}</strong></td>
            <td><span class="${row.numericValue !== null ? "dash-num-value" : "results-value-placeholder"}">${row.valueDisplay}</span></td>
            <td><span class="dash-unit">${row.unit}</span></td>
            <td><span class="dash-method">${row.method}</span></td>
          </tr>
        `
        )
        .join("");
    }

    function renderVisualization(rows) {
      const numericRows = rows.filter((r) => typeof r.numericValue === "number" && Number.isFinite(r.numericValue));

      if (numericRows.length === 0) {
        chartContainerEl.innerHTML = `
          <div class="results-empty">
            Charts will appear when calculated or predicted property values are available.
          </div>
        `;
        return;
      }

      // Render separate horizontal bar charts per compatible unit
      const groups = groupNumericRecordsByUnit(
        numericRows.map((r) => ({ name: r.name, value: r.numericValue, unit: r.unit }))
      );

      let html = '<div class="dash-charts-stack">';
      groups.forEach((items, unit) => {
        const hasNegative = items.some((item) => item.value < 0);
        const maxAbs = Math.max(...items.map((item) => Math.abs(item.value)), 1);
        const barsHtml = items
          .map((item) => {
            if (hasNegative) {
              const halfPct = Math.min(50, (Math.abs(item.value) / maxAbs) * 50);
              const leftPct = item.value >= 0 ? 50 : 50 - halfPct;
              return `
                <div class="dash-bar-row">
                  <span class="dash-bar-label">${item.name}</span>
                  <div class="compare-signed-track" aria-hidden="true">
                    <span class="compare-zero-line"></span>
                    <div class="compare-signed-fill compare-fill--b chart-bar-animate" style="left: ${leftPct.toFixed(1)}%; width: ${halfPct.toFixed(1)}%;"></div>
                  </div>
                  <span class="dash-bar-val">${item.value} ${unit}</span>
                </div>
              `;
            }

            const pct = Math.max(4, Math.min(100, (item.value / maxAbs) * 100));
            return `
              <div class="dash-bar-row">
                <span class="dash-bar-label">${item.name}</span>
                <div class="dash-bar-track" aria-hidden="true">
                  <div class="dash-bar-fill chart-bar-animate" style="width: ${pct.toFixed(1)}%;"></div>
                </div>
                <span class="dash-bar-val">${item.value} ${unit}</span>
              </div>
            `;
          })
          .join("");

        html += `
          <div class="dash-chart-group">
            <span class="dash-chart-unit-label">Scale: ${unit}${hasNegative ? " (centered zero)" : ""}</span>
            ${barsHtml}
          </div>
        `;
      });
      html += "</div>";
      chartContainerEl.innerHTML = html;
    }

    function renderAnalysisNotes(rows, snapshot) {
      if (!notesContainerEl) return;

      const hasComputedValues = rows.some((r) => typeof r.numericValue === "number");
      if (!hasComputedValues) {
        notesContainerEl.innerHTML = `
          <p class="dash-empty-note">
            Interpretation is unavailable until molecular calculations or a prediction model are connected.
          </p>
        `;
        return;
      }

      const molName = snapshot.molecule.moleculeName || "the selected molecule";
      const summaryLines = rows
        .filter((r) => typeof r.numericValue === "number")
        .map((r) => `<li><strong>${r.name}:</strong> ${r.valueDisplay} ${r.unit} (${r.method})</li>`)
        .join("");

      notesContainerEl.innerHTML = `
        <p style="font-size: 0.92rem; color: var(--text-secondary); margin-bottom: 0.55rem;">
          Computed descriptor summary for ${molName}:
        </p>
        <ul class="dash-notes-list">${summaryLines}</ul>
      `;
    }

    function renderModelReliability(opStatus, snapshot) {
      const hasComputedModel = Boolean(
        snapshot.results &&
          Array.isArray(snapshot.results.computedRecords) &&
          snapshot.results.computedRecords.length > 0
      );

      if (reliabilityMethodEl) {
        reliabilityMethodEl.textContent = hasComputedModel
          ? "OpenChemLib Descriptors & Reference Constants (No ML model)"
          : "Interface prototype (awaiting run)";
      }
      if (reliabilityValidationEl) {
        reliabilityValidationEl.textContent = hasComputedModel ? "Cheminformatics rules / literature values" : "Not available";
      }
      if (reliabilityConfidenceEl) {
        reliabilityConfidenceEl.textContent = "Not available (no ML uncertainty model)";
      }
      if (reliabilitySourceEl) {
        reliabilitySourceEl.textContent = hasComputedModel ? "OpenChemLib 9.26 + curated reference constants" : "Not connected";
      }
      if (reliabilityNoticeEl) {
        reliabilityNoticeEl.hidden = hasComputedModel;
      }
    }

    function renderExportControl(rows, snapshot) {
      const hasExportableData = Boolean(
        snapshot.results &&
          snapshot.molecule &&
          snapshot.molecule.smiles &&
          rows.length > 0
      );

      exportBtn.disabled = !hasExportableData;

      if (exportHintEl) {
        if (!snapshot.molecule || !snapshot.molecule.smiles) {
          exportHintEl.textContent =
            "Export is disabled until a molecule is entered and Run Prediction is completed.";
        } else if (!snapshot.results) {
          exportHintEl.textContent =
            "Export is disabled until you click Run Prediction to generate demo or calculated results.";
        } else if (rows.length === 0) {
          exportHintEl.textContent =
            "Export is disabled because no properties are selected.";
        } else {
          exportHintEl.textContent = `Ready to export ${rows.length} ${rows.length === 1 ? "row" : "rows"} as CSV.`;
        }
      }
    }

    function renderDashboard(snapshot) {
      latestSnapshot = snapshot;
      const opStatus = resolveOperationStatus(snapshot);
      const hasMol = Boolean(snapshot.molecule && snapshot.molecule.smiles);
      const rows = getRowsForDisplay(snapshot, opStatus);

      renderSummary(snapshot, opStatus);
      renderPropertyTable(rows, hasMol);
      renderVisualization(rows);
      renderAnalysisNotes(rows, snapshot);
      renderModelReliability(opStatus, snapshot);
      renderExportControl(rows, snapshot);
    }

    exportBtn.addEventListener("click", () => {
      const opStatus = resolveOperationStatus(latestSnapshot);
      const rows = getRowsForDisplay(latestSnapshot, opStatus);
      if (!latestSnapshot.results || !latestSnapshot.molecule || !latestSnapshot.molecule.smiles || rows.length === 0) {
        return;
      }

      const molName = latestSnapshot.molecule.moleculeName || "Custom Molecule";
      const smiles = latestSnapshot.molecule.smiles;

      const csvLines = [
        [
          "Molecule name",
          "SMILES",
          "Property name",
          "Property value",
          "Unit",
          "Calculation method",
          "Status",
        ]
          .map(escapeCsvCell)
          .join(","),
      ];

      rows.forEach((row) => {
        csvLines.push(
          [molName, smiles, row.name, row.valueDisplay, row.unit, row.method, row.status]
            .map(escapeCsvCell)
            .join(",")
        );
      });

      const csvContent = csvLines.join("\r\n");
      const safeName = molName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${safeName || "molecule"}-analysis-results.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    });

    document.addEventListener("molecularai:predictionchange", (event) => {
      if (event.detail) {
        renderDashboard(event.detail);
      }
    });

    if (window.PredictionStateBridge && typeof window.PredictionStateBridge.getSnapshot === "function") {
      renderDashboard(window.PredictionStateBridge.getSnapshot());
    } else {
      renderDashboard(latestSnapshot);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initResultsDashboard);
  } else {
    initResultsDashboard();
  }
})();
