/**
 * MolecularAI — Shared Light Scientific Application Shell
 * Renders the sidebar navigation, top header bar, molecular bond logo,
 * footer, mobile drawer, and subtle entrance/hover helpers across all pages.
 */

(function () {
  "use strict";

  const NAV_ITEMS = [
    {
      key: "home",
      label: "Dashboard",
      href: "index.html",
      icon: '<rect x="3" y="3" width="6" height="6" rx="1" /><rect x="11" y="3" width="6" height="6" rx="1" /><rect x="3" y="11" width="6" height="6" rx="1" /><rect x="11" y="11" width="6" height="6" rx="1" />',
    },
    {
      key: "molecules",
      label: "Molecule Library",
      href: "molecules.html",
      icon: '<circle cx="6.5" cy="13.5" r="2.5" /><circle cx="13.5" cy="6.5" r="2.5" /><circle cx="14" cy="14" r="2" /><line x1="8.3" y1="11.7" x2="11.7" y2="8.3" /><line x1="8.8" y1="13.7" x2="12" y2="14" />',
    },
    {
      key: "predict",
      label: "Prediction Lab",
      href: "predict.html",
      icon: '<path d="M7.5 3.5H12.5M8.5 3.5V7.8L4.5 14.8C4 15.6 4.6 16.5 5.6 16.5H14.4C15.4 16.5 16 15.6 15.5 14.8L11.5 7.8V3.5" />',
    },
    {
      key: "compare",
      label: "Compare Molecules",
      href: "compare.html",
      icon: '<rect x="2.5" y="4" width="6" height="12" rx="1" /><rect x="11.5" y="4" width="6" height="12" rx="1" />',
    },
    {
      key: "history",
      label: "Prediction History",
      href: "history.html",
      icon: '<circle cx="10" cy="10" r="7" /><polyline points="10,6 10,10 12.8,11.8" />',
    },
    {
      key: "about",
      label: "About Project",
      href: "about.html",
      icon: '<circle cx="10" cy="10" r="7" /><line x1="10" y1="9" x2="10" y2="14" /><circle cx="10" cy="6.4" r="0.6" fill="currentColor" />',
    },
  ];

  function createMolecularLogoSvg() {
    return `
      <svg class="brand-logo" viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <line x1="8" y1="18" x2="14" y2="10" stroke="#4a5968" stroke-width="1.75" stroke-linecap="round" />
        <line x1="14" y1="10" x2="21.5" y2="14.5" stroke="#4a5968" stroke-width="1.75" stroke-linecap="round" />
        <line x1="13" y1="12.5" x2="19.5" y2="16.4" stroke="#0f6e6a" stroke-width="1.45" stroke-linecap="round" />
        <line x1="14" y1="10" x2="14" y2="4.5" stroke="#4a5968" stroke-width="1.75" stroke-linecap="round" />
        <circle cx="8" cy="18" r="2.6" fill="#ffffff" stroke="#13202e" stroke-width="1.65" />
        <circle cx="14" cy="10" r="2.9" fill="#0f6e6a" />
        <circle cx="21.5" cy="14.5" r="2.5" fill="#ffffff" stroke="#0f6e6a" stroke-width="1.65" />
        <circle cx="14" cy="4.5" r="2.2" fill="#ffffff" stroke="#13202e" stroke-width="1.6" />
      </svg>
    `.trim();
  }

  function getDbCount() {
    return window.MolecularLibraryData && Array.isArray(window.MolecularLibraryData.MOLECULE_LIBRARY)
      ? window.MolecularLibraryData.MOLECULE_LIBRARY.length
      : 61;
  }

  function renderSidebar(activeKey) {
    const isHome = activeKey === "home";
    const dbCount = getDbCount();
    const sidebarDesc = isHome
      ? "Curated chemical reference database, 3D/2D structure viewer, and descriptor analysis interface."
      : `${dbCount}-molecule reference database, 3D/2D structure viewer, and descriptor analysis interface.`;
    const linksHtml = NAV_ITEMS.map((item) => {
      const isActive = item.key === activeKey || (activeKey === "project" && item.key === "about");
      const activeClass = isActive ? " is-active" : "";
      const ariaCurrent = isActive ? ' aria-current="page"' : "";
      return `
        <li>
          <a class="sidebar-link${activeClass}" href="${item.href}"${ariaCurrent}>
            <svg class="sidebar-icon" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              ${item.icon}
            </svg>
            <span>${item.label}</span>
          </a>
        </li>
      `;
    }).join("");

    return `
      <div class="sidebar-inner">
        <div class="sidebar-brand-row">
          <a class="brand" href="index.html">
            ${createMolecularLogoSvg()}
            <span>MolecularAI</span>
          </a>
          <button
            class="sidebar-close-btn"
            type="button"
            aria-label="Close navigation sidebar"
          >
            &times;
          </button>
        </div>

        <div class="sidebar-section-label">Workspace</div>
        <ul class="sidebar-nav-list">
          ${linksHtml}
        </ul>

        <div class="sidebar-meta">
          <span class="sidebar-meta-title">Computational Chemistry</span>
          <p class="sidebar-meta-text">
            ${sidebarDesc}
          </p>
          <a class="sidebar-meta-link" href="project.html">Project Background &rarr;</a>
        </div>
      </div>
    `;
  }

  function renderTopHeader(activeKey) {
    const currentItem = NAV_ITEMS.find((i) => i.key === activeKey);
    const pageLabel =
      activeKey === "project"
        ? "Project Background"
        : currentItem
          ? currentItem.label
          : "MolecularAI";

    const isHome = activeKey === "home";
    const dbCount = getDbCount();
    const countPillHtml = isHome
      ? ""
      : `<span class="topbar-pill">${dbCount} Molecules Loaded</span>`;

    return `
      <a class="skip-link" href="#main-content">Skip to main content</a>
      <div class="topbar">
        <div class="topbar-left">
          <button
            class="nav-toggle"
            type="button"
            aria-expanded="false"
            aria-controls="app-sidebar"
            aria-label="Open navigation menu"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </button>
          <span class="topbar-breadcrumb">${pageLabel}</span>
        </div>

        <div class="topbar-right">
          ${countPillHtml}
          <a class="topbar-action" href="predict.html">Open Prediction Lab</a>
        </div>
      </div>
    `;
  }

  function renderFooter() {
    const footerItems = [
      ...NAV_ITEMS,
      { key: "project", label: "Project Overview", href: "project.html" },
      { key: "references", label: "References", href: "about.html#references" },
    ];
    const navLinksHtml = footerItems
      .map((item) => `<li><a href="${item.href}">${item.label}</a></li>`)
      .join("");

    return `
      <div class="container">
        <div class="footer-grid">
          <div class="footer-brand-col">
            <a class="brand" href="index.html">
              ${createMolecularLogoSvg()}
              <span>MolecularAI</span>
            </a>
            <p class="footer-description">
              AI-Based Molecular Property Prediction Using Computational Chemistry &mdash; exploring chemical structures, molecular descriptors, and property analysis.
            </p>
          </div>
          <div class="footer-nav-col">
            <span class="footer-nav-heading">Navigation</span>
            <ul class="footer-nav-list">
              ${navLinksHtml}
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>Student Engineering Project</span>
          <span>&copy; 2026 MolecularAI</span>
        </div>
      </div>
    `;
  }

  function initSidebarToggle(headerEl, sidebarEl, backdropEl) {
    const toggleBtn = headerEl.querySelector(".nav-toggle");
    const closeBtn = sidebarEl.querySelector(".sidebar-close-btn");
    if (!toggleBtn) return;

    function openSidebar() {
      sidebarEl.classList.add("is-open");
      backdropEl.classList.add("is-visible");
      toggleBtn.setAttribute("aria-expanded", "true");
    }

    function closeSidebar() {
      sidebarEl.classList.remove("is-open");
      backdropEl.classList.remove("is-visible");
      toggleBtn.setAttribute("aria-expanded", "false");
    }

    toggleBtn.addEventListener("click", () => {
      if (sidebarEl.classList.contains("is-open")) {
        closeSidebar();
      } else {
        openSidebar();
      }
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", closeSidebar);
    }

    backdropEl.addEventListener("click", closeSidebar);

    sidebarEl.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeSidebar);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && sidebarEl.classList.contains("is-open")) {
        closeSidebar();
        toggleBtn.focus();
      }
    });
  }

  function initHeroStructureInspector() {
    const readout = document.getElementById("hero-inspect-readout");
    const interactiveElements = document.querySelectorAll("[data-mol-label]");
    if (!readout || interactiveElements.length === 0) return;

    const defaultText = readout.textContent;

    interactiveElements.forEach((element) => {
      const label = element.getAttribute("data-mol-label");
      const showLabel = () => {
        readout.textContent = label;
      };
      const resetLabel = () => {
        readout.textContent = defaultText;
      };

      element.addEventListener("mouseenter", showLabel);
      element.addEventListener("focus", showLabel);
      element.addEventListener("mouseleave", resetLabel);
      element.addEventListener("blur", resetLabel);
    });
  }

  function mountLayout() {
    const mainEl = document.querySelector("main");
    if (mainEl && !mainEl.id) {
      mainEl.id = "main-content";
    }

    const headerEl = document.getElementById("site-header");
    const activeKey = headerEl ? headerEl.getAttribute("data-active") || "home" : "home";

    document.body.classList.add("has-sidebar");

    // Mount persistent sidebar & mobile backdrop
    let sidebarEl = document.getElementById("app-sidebar");
    if (!sidebarEl) {
      sidebarEl = document.createElement("aside");
      sidebarEl.id = "app-sidebar";
      sidebarEl.className = "app-sidebar";
      sidebarEl.setAttribute("aria-label", "Primary sidebar navigation");
      document.body.insertBefore(sidebarEl, document.body.firstChild);
    }
    sidebarEl.innerHTML = renderSidebar(activeKey);

    let backdropEl = document.getElementById("sidebar-backdrop");
    if (!backdropEl) {
      backdropEl = document.createElement("div");
      backdropEl.id = "sidebar-backdrop";
      backdropEl.className = "sidebar-backdrop";
      document.body.appendChild(backdropEl);
    }

    if (headerEl) {
      headerEl.classList.add("site-header");
      headerEl.innerHTML = renderTopHeader(activeKey);
      initSidebarToggle(headerEl, sidebarEl, backdropEl);
    }

    const footerEl = document.getElementById("site-footer");
    if (footerEl) {
      footerEl.classList.add("site-footer");
      footerEl.innerHTML = renderFooter();
    }

    initHeroStructureInspector();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountLayout);
  } else {
    mountLayout();
  }
})();
