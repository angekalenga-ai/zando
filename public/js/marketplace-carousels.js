"use strict";

/* ZANDO — CARROUSELS PRODUITS ET BOUTIQUES */

function zandoSetupCarousel(elementId) {
    const element = document.getElementById(elementId);
    if (!element) return;

    const buttons = document.querySelectorAll(
        `[data-carousel-target="${elementId}"]`
    );

    buttons.forEach(button => {
        button.addEventListener("click", () => {
            const direction = Number(button.dataset.direction || 1);

            element.scrollBy({
                left: direction * element.clientWidth * 0.8,
                behavior: "smooth"
            });
        });
    });

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    let paused = false;

    element.addEventListener("mouseenter", () => paused = true);
    element.addEventListener("mouseleave", () => paused = false);
    element.addEventListener("focusin", () => paused = true);
    element.addEventListener("focusout", () => paused = false);
    element.addEventListener("touchstart", () => paused = true, { passive: true });
    element.addEventListener("touchend", () => {
        window.setTimeout(() => paused = false, 3500);
    }, { passive: true });

    window.setInterval(() => {
        if (paused || element.scrollWidth <= element.clientWidth + 5) {
            return;
        }

        const end = element.scrollLeft + element.clientWidth;
        const atEnd = end >= element.scrollWidth - 8;

        element.scrollTo({
            left: atEnd ? 0 : element.scrollLeft + element.clientWidth * 0.75,
            behavior: "smooth"
        });
    }, 4500);
}

function zandoSafeImageURL(value) {
    if (!value || typeof value !== "string") return null;

    try {
        const url = new URL(value, window.location.origin);
        return ["https:", "http:"].includes(url.protocol)
            ? url.href
            : null;
    } catch {
        return null;
    }
}

function zandoEscapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

async function zandoLoadPublicStores() {
    const container = document.getElementById("storesCarousel");
    if (!container) return;

    try {
        const { data, error } = await supabaseClient
            .from("stores")
            .select("id, name, slug, description, logo_url, status, created_at")
            .eq("status", "active")
            .order("created_at", { ascending: false })
            .limit(12);

        if (error) throw error;

        if (!data || data.length === 0) {
            container.innerHTML =
                '<div class="stores-empty">Les boutiques approuvées apparaîtront ici dès leur publication.</div>';
            return;
        }

        container.innerHTML = data.map(store => {
            const logoUrl = zandoSafeImageURL(store.logo_url);

            const logoHTML = logoUrl
                ? `<img src="${zandoEscapeHTML(logoUrl)}"
                        alt="Logo de ${zandoEscapeHTML(store.name)}"
                        loading="lazy">`
                : '<span aria-hidden="true">🏪</span>';

            return `
                <article class="store-card" data-store-id="${zandoEscapeHTML(store.id)}">
                    <div class="store-card-logo">
                        ${logoHTML}
                    </div>
                    <h3>${zandoEscapeHTML(store.name)}</h3>
                    <p>${zandoEscapeHTML(store.description || "Découvrez les produits de cette boutique.")}</p>
                    <span class="store-card-status">✓ Boutique approuvée</span>
                </article>
            `;
        }).join("");

        zandoSetupCarousel("storesCarousel");

    } catch (error) {
        console.error("Zando — chargement des boutiques :", error);
        container.innerHTML =
            '<div class="stores-empty">Les boutiques ne peuvent pas être chargées pour le moment.</div>';
    }
}

document.addEventListener("DOMContentLoaded", () => {
    zandoSetupCarousel("productsGrid");
    zandoLoadPublicStores();
});
