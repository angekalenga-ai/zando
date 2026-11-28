/* ZANDO 2.0 — Navigation responsive */
(() => {
    "use strict";

    const toggle = document.getElementById("mobileNavToggle");
    const menu = document.getElementById("mainNav");

    if (!toggle || !menu) return;

    const closeMenu = () => {
        menu.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Ouvrir le menu");
        toggle.textContent = "☰";
    };

    const openMenu = () => {
        menu.classList.add("is-open");
        toggle.setAttribute("aria-expanded", "true");
        toggle.setAttribute("aria-label", "Fermer le menu");
        toggle.textContent = "×";
    };

    toggle.addEventListener("click", () => {
        if (menu.classList.contains("is-open")) {
            closeMenu();
        } else {
            openMenu();
        }
    });

    menu.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", closeMenu);
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeMenu();
    });

    document.addEventListener("click", event => {
        if (
            menu.classList.contains("is-open") &&
            !menu.contains(event.target) &&
            !toggle.contains(event.target)
        ) {
            closeMenu();
        }
    });

    window.addEventListener("resize", () => {
        if (window.innerWidth > 700) closeMenu();
    });

    document.querySelectorAll(".mobile-bottom-nav button[data-action]").forEach(button => {
        button.addEventListener("click", () => {
            const action = button.dataset.action;
            const targetId = action === "cart" ? "cartButton" :
                             action === "account" ? "accountButton" : null;
            if (targetId) document.getElementById(targetId)?.click();
        });
    });

    const bottomNav = document.querySelector(".mobile-bottom-nav");

    if (bottomNav) {
        bottomNav.querySelectorAll('a[href^="#"]').forEach(link => {
            link.addEventListener("click", () => {
                bottomNav.querySelectorAll("a").forEach(item => {
                    item.classList.remove("active");
                });
                link.classList.add("active");
            });
        });
    }
})();
