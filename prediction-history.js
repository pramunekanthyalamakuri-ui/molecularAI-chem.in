/**
 * MolecularAI — Prediction History Page Controller
 * Displays logged Prediction Lab runs from localStorage alongside clearly
 * labeled illustrative sample records when no user runs have been saved yet.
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

  function initPredictionHistory() {
    const dataApi = window.MolecularLibraryData;
    if (!dataApi) return;

    const { SAMPLE_HISTORY_RECORDS, readPredictionHistory, clearPredictionHistory } = dataApi;

    const searchEl = document.getElementById("history-search-input");
    const clearSearchBtn = document.getElementById("history-clear-search-btn");
    const exportBtn = document.getElementById("history-export-btn");
    const clearHistoryBtn = document.getElementById("history-clear-btn");
    const modeNoticeEl = document.getElementById("history-mode-notice");
    const tableBodyEl = document.getElementById("history-table-tbody");
    const countEl = document.getElementById("history-count");

    if (!tableBodyEl) return;

    let query = "";

    function getDisplayRecords() {
      const userRecords = readPredictionHistory();
      const usingSamples = userRecords.length === 0;
      const baseList = usingSamples ? SAMPLE_HISTORY_RECORDS : userRecords;
      const q = query.trim().toLowerCase();

      const filtered = baseList.filter((rec) => {
        if (!q) return true;
        return (
          (rec.moleculeName && rec.moleculeName.toLowerCase().includes(q)) ||
          (rec.smiles && rec.smiles.toLowerCase().includes(q)) ||
          (rec.formula && rec.formula.toLowerCase().includes(q))
        );
      });

      return { usingSamples, totalCount: baseList.length, filtered };
    }

    function formatProp(rec, key) {
      const p = rec.properties && rec.properties[key];
      if (!p || typeof p.value !== "number") return "\u2014";
      return `${p.value} ${p.unit}`;
    }

    function render() {
      const { usingSamples, totalCount, filtered } = getDisplayRecords();

      if (modeNoticeEl) {
        modeNoticeEl.innerHTML = usingSamples
          ? "<strong>Illustrative Sample History:</strong> No user Prediction Lab runs are saved yet. Showing 3 illustrative sample entries until you run an analysis in <a href=\"predict.html\">Prediction Lab</a>."
          : `<strong>Saved Prediction Runs:</strong> Showing your logged Prediction Lab analyses (${totalCount} recorded).`;
      }

      if (countEl) {
        countEl.textContent = `Showing ${filtered.length} of ${totalCount} entries`;
      }

      if (clearHistoryBtn) {
        clearHistoryBtn.disabled = usingSamples;
      }

      if (exportBtn) {
        exportBtn.disabled = filtered.length === 0;
      }

      if (clearSearchBtn) {
        clearSearchBtn.disabled = query.length === 0;
      }

      if (filtered.length === 0) {
        tableBodyEl.innerHTML = `
          <tr>
            <td colspan="7" class="results-value-placeholder">
              No matching history entries found. Try another search term.
            </td>
          </tr>
        `;
        return;
      }

      tableBodyEl.innerHTML = filtered
        .map((rec) => {
          const targetHref = rec.moleculeId
            ? `predict.html?molecule=${encodeURIComponent(rec.moleculeId)}`
            : "predict.html";

          return `
            <tr>
              <td>
                <strong>${rec.moleculeName}</strong>
                <span class="property-meta">${rec.formula || "\u2014"}</span>
              </td>
              <td><code class="preview-smiles-code">${rec.smiles}</code></td>
              <td><span class="dash-num-value">${formatProp(rec, "molecularWeight")}</span></td>
              <td><span class="dash-num-value">${formatProp(rec, "logP")}</span></td>
              <td><span class="dash-num-value">${formatProp(rec, "tpsa")}</span></td>
              <td>
                <span class="dash-method">${rec.source || "Recorded"}</span>
                <span class="property-meta">${rec.timestamp}</span>
              </td>
              <td><a class="btn btn-secondary viewer-btn" href="${targetHref}">Open in Lab</a></td>
            </tr>
          `;
        })
        .join("");
    }

    if (searchEl) {
      searchEl.addEventListener("input", () => {
        query = searchEl.value;
        render();
      });
    }

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener("click", () => {
        query = "";
        if (searchEl) {
          searchEl.value = "";
          searchEl.focus();
        }
        render();
      });
    }

    if (clearHistoryBtn) {
      clearHistoryBtn.addEventListener("click", () => {
        clearPredictionHistory();
        render();
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        const { filtered } = getDisplayRecords();
        if (filtered.length === 0) return;

        const lines = [
          ["Molecule", "Formula", "SMILES", "Molecular Weight", "LogP", "TPSA", "Source", "Timestamp"]
            .map(escapeCsvCell)
            .join(","),
        ];

        filtered.forEach((rec) => {
          lines.push(
            [
              rec.moleculeName,
              rec.formula || "",
              rec.smiles,
              formatProp(rec, "molecularWeight"),
              formatProp(rec, "logP"),
              formatProp(rec, "tpsa"),
              rec.source || "",
              rec.timestamp || "",
            ]
              .map(escapeCsvCell)
              .join(",")
          );
        });

        const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "molecularai-prediction-history.csv";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      });
    }

    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPredictionHistory);
  } else {
    initPredictionHistory();
  }
})();
