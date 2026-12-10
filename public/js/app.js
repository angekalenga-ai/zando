/* =====================================================
   ZANDO — FRONTEND APPLICATION
===================================================== */

"use strict";
/* =====================================================
   SUPABASE
===================================================== */

const SUPABASE_URL =
    "https://kcrliiinrjlrcspnaeac.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable_iv3rzG16WGv7e7DObdzCNw_dDs4VDM3";

const supabaseClient =
    window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );

/* =====================================================
   SUPABASE — TEST CONNECTION
===================================================== */

async function testSupabaseConnection() {
    try {
        const { data, error } = await supabaseClient
            .from("products")
            .select("id, name, price, currency, status")
            .limit(5);

        if (error) {
            console.error("❌ Supabase:", error);
            return;
        }

        console.log("✅ Supabase connecté !");
        console.log("Produits:", data);

    } catch (error) {
        console.error("❌ Erreur connexion Supabase:", error);
    }
}

/* =====================================================
   PRODUCTS — SUPABASE
===================================================== */

async function loadSupabaseProducts() {

    if (!productsGrid) return;

    try {

        const { data, error } = await supabaseClient
            .from("products")
            .select(`
                id,
                name,
                description,
                price,
                compare_at_price,
                currency,
                stock_quantity,
                status,
                categories (
                    name
                ),
                stores (
                    name
                ),
                product_images (
                    image_url,
                    alt_text,
                    sort_order
                ),
                product_variants (
                    id,
                    sku,
                    attributes,
                    price,
                    compare_at_price,
                    currency,
                    stock_quantity,
                    image_url,
                    status
                )
            `)
            .eq("status", "active")
            .order("created_at", {
                ascending: false
            });

        if (error) {
            console.error(
                "❌ Impossible de charger les produits Supabase :",
                error
            );
            return;
        }

        console.log(
            "✅ Produits Supabase chargés :",
            data
        );

        if (!data || data.length === 0) {
            console.log(
                "ℹ️ Aucun produit actif dans Supabase."
            );
            return;
        }

        renderSupabaseProducts(data);

    } catch (error) {

        console.error(
            "❌ Erreur chargement produits :",
            error
        );

    }

}


/* =====================================================
   RENDER SUPABASE PRODUCTS
===================================================== */

function renderSupabaseProducts(products) {

    if (!productsGrid) return;

    const html = products.map((product) => {

        const category =
            product.categories?.name ||
            "Autre";

        const currency =
            product.currency || "USD";

        const price =
            Number(product.price || 0);

        const oldPrice =
            product.compare_at_price
                ? Number(product.compare_at_price)
                : null;

        const image =
            product.product_images
                ?.sort(
                    (a, b) =>
                        a.sort_order - b.sort_order
                )[0];

        const imageHTML = image
            ? `
                <img
                    src="${escapeHTML(image.image_url)}"
                    alt="${escapeHTML(
                        image.alt_text ||
                        product.name
                    )}"
                    loading="lazy"
                >
            `
            : "📦";

        return `
            <article
                class="product-card"
                data-category="${escapeHTML(category)}"
                data-product-id="${escapeHTML(product.id)}"
            >

                <div class="product-card-image">

                    ${imageHTML}

                    <span class="product-badge">
                        Nouveau
                    </span>

                </div>

                <div class="product-card-body">

                    <small>
                        ${escapeHTML(category)}
                    </small>

                    <h3>
                        ${escapeHTML(product.name)}
                    </h3>

                    <div class="rating">
                        ⭐⭐⭐⭐⭐
                        <span>Produit Zando</span>
                    </div>

                    <div class="product-bottom">

                        <div>

                            <strong>
                                ${price.toFixed(2)}
                                ${escapeHTML(currency)}
                            </strong>

                            ${
                                oldPrice
                                    ? `
                                    <del>
                                        ${oldPrice.toFixed(2)}
                                        ${escapeHTML(currency)}
                                    </del>
                                    `
                                    : ""
                            }

                        </div>

                        <button
                            class="add-cart"
                            data-product-id="${escapeHTML(product.id)}"
                            data-product="${escapeHTML(product.name)}"
                            data-price="${price}"
                            data-currency="${escapeHTML(currency)}"
                        >
                            + 🛒
                        </button>

                    </div>

                </div>

            </article>
        `;

    }).join("");

    productsGrid.innerHTML = html;

    /*
     * Les boutons viennent d'être créés
     * dynamiquement. On doit donc
     * réattacher leurs événements.
     */

    setupCartButtons();

}

/* =====================================================
   SUPABASE CART
===================================================== */

async function addProductToSupabaseCart(
    productId,
    productName,
    selectedVariant = null
) {

    const user = await getCurrentUser();

    if (!user) {

        showModal(`
            <h2>Connexion nécessaire 👤</h2>

            <p>
                Connectez-vous à votre compte
                pour ajouter des produits à votre panier.
            </p>

            <br>

            <button
                class="btn btn-primary"
                onclick="closeModal()"
            >
                Fermer
            </button>
        `);

        return;
    }

    try {

        /*
         * Récupérer le panier de l'utilisateur.
         */

        const {
            data: cart,
            error: cartError
        } = await supabaseClient
            .from("carts")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (cartError) {
            throw cartError;
        }

        if (!cart) {

            console.error(
                "❌ Panier utilisateur introuvable."
            );

            showModal(`
                <h2>Panier indisponible</h2>

                <p>
                    Impossible de récupérer votre panier.
                    Veuillez réessayer.
                </p>

                <br>

                <button
                    class="btn btn-primary"
                    onclick="closeModal()"
                >
                    Fermer
                </button>
            `);

            return;
        }

        /*
         * Vérifier si le produit existe déjà
         * dans le panier.
         */

        let cartItemQuery = supabaseClient
            .from("cart_items")
            .select("id, quantity")
            .eq("cart_id", cart.id)
            .eq("product_id", productId);

        if (selectedVariant) {
            cartItemQuery = cartItemQuery.eq(
                "variant_id",
                selectedVariant.id
            );
        } else {
            cartItemQuery = cartItemQuery.is(
                "variant_id",
                null
            );
        }

        const {
            data: existingItem,
            error: itemError
        } = await cartItemQuery.maybeSingle();

        if (itemError) {
            throw itemError;
        }

        if (existingItem) {

            const newQuantity =
                existingItem.quantity + 1;

            const {
                error: updateError
            } = await supabaseClient
                .from("cart_items")
                .update({
                    quantity: newQuantity
                })
                .eq("id", existingItem.id);

            if (updateError) {
                throw updateError;
            }

        } else {

            const {
                error: insertError
            } = await supabaseClient
                .from("cart_items")
                .insert({
                    cart_id: cart.id,
                    product_id: productId,
                    variant_id: selectedVariant ? selectedVariant.id : null,
                    quantity: 1
                });

            if (insertError) {
                throw insertError;
            }

        }

        console.log(
            "✅ Produit ajouté au panier Supabase :",
            productId
        );

        /*
         * Conserver temporairement le panier local
         * pour l'affichage du compteur existant.
         */

        const {
    data: productData,
    error: productDataError
} = await supabaseClient
    .from("products")
    .select("id, name, price, currency, store_id")
    .eq("id", productId)
    .single();

if (productDataError) {
    throw productDataError;
}

const localProduct = {
    id: productData.id,
    name: productData.name,
    store_id: productData.store_id,
    price: selectedVariant
        ? Number(selectedVariant.price || 0)
        : Number(productData.price || 0),
    currency: selectedVariant
        ? (selectedVariant.currency || "USD")
        : (productData.currency || "USD"),
    variant_id: selectedVariant
        ? selectedVariant.id
        : null,
    variant_attributes: selectedVariant
        ? (selectedVariant.attributes || {})
        : {}
};

        const existingLocal =
            state.cart.find(
                item =>
                    item.id === productId &&
                    (item.variant_id || null) ===
                    (selectedVariant ? selectedVariant.id : null)
            );

        if (existingLocal) {

            existingLocal.quantity += 1;

        } else {

            state.cart.push({
                ...localProduct,
                quantity: 1
            });

        }


        updateCartCounter();

        showModal(`
            <div class="modal-success">

                <h2>Produit ajouté 🛒</h2>

                <p>
                    <strong>
                        ${escapeHTML(productName)}
                    </strong>
                    a été ajouté à votre panier.
                </p>

                <br>

                <button
                    class="btn btn-primary"
                    onclick="closeModal()"
                >
                    Continuer mes achats
                </button>

            </div>
        `);

    } catch (error) {

        console.error(
            "❌ Erreur panier Supabase :",
            error
        );

        showModal(`
            <h2>Erreur</h2>

            <p>
                Impossible d'ajouter ce produit
                au panier.
            </p>

            <br>

            <button
                class="btn btn-primary"
                onclick="closeModal()"
            >
                Fermer
            </button>
        `);

    }

}

/* =====================================================
   AUTHENTICATION — SUPABASE
===================================================== */

async function getCurrentUser() {

    try {

        const {
            data: { user },
            error
        } = await supabaseClient.auth.getUser();

        if (error) {

            console.error(
                "❌ Erreur récupération utilisateur :",
                error
            );

            return null;
        }

        return user;

    } catch (error) {

        console.error(
            "❌ Erreur Auth Supabase :",
            error
        );

        return null;
    }
}


/* =====================================================
   AUTH STATE
===================================================== */

async function setupAuth() {

    const user = await getCurrentUser();

    if (user) {

        console.log(
            "✅ Utilisateur Zando connecté :",
            user.id
        );

        await loadCartFromSupabase();

        updateCartCounter();

    } else {

        console.log(
            "ℹ️ Aucun utilisateur Zando connecté."
        );

        state.cart = [];

        updateCartCounter();

    }

    supabaseClient.auth.onAuthStateChange(
        async (event, session) => {

            console.log(
                "🔐 Auth event :",
                event
            );

            if (session?.user) {

                console.log(
                    "✅ Session Zando active."
                );

                await loadCartFromSupabase();

                updateCartCounter();

            } else {

                console.log(
                    "ℹ️ Session Zando terminée."
                );

                state.cart = [];

                updateCartCounter();

            }

        }
    );

}


/* =====================================================
   STATE
===================================================== */

const state = {
    cart: [],
    activeCategory: null
};


/* =====================================================
   DOM ELEMENTS
===================================================== */

const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");

const productsGrid = document.getElementById("productsGrid");
const emptyMessage = document.getElementById("emptyMessage");

const cartCount = document.getElementById("cartCount");

const modalOverlay = document.getElementById("modalOverlay");
const modalContent = document.getElementById("modalContent");
const modalClose = document.getElementById("modalClose");

const accountButton = document.getElementById("accountButton");
const cartButton = document.getElementById("cartButton");

const sellerButton = document.getElementById("sellerButton");

const currentYear = document.getElementById("currentYear");


/* =====================================================
   INITIALIZATION
===================================================== */

document.addEventListener("DOMContentLoaded", () => {

    loadCartFromSupabase();

    setupSearch();

    setupCategories();

    setupCartButtons();

    setupAccount();

    setupSeller();

    setupModal();

    updateYear();

    testSupabaseConnection();

    loadSupabaseProducts();

    setupAuth();

});


/* =====================================================
   YEAR
===================================================== */

function updateYear() {

    if (currentYear) {
        currentYear.textContent = new Date().getFullYear();
    }

}


/* =====================================================
   SEARCH
===================================================== */

function setupSearch() {

    if (!searchForm) return;

    searchForm.addEventListener("submit", (event) => {

        event.preventDefault();

        const query = searchInput.value
            .trim()
            .toLowerCase();

        filterProducts(query);

        document
            .getElementById("produits")
            ?.scrollIntoView({
                behavior: "smooth"
            });

    });

}


function filterProducts(query = "") {

    const products =
        productsGrid.querySelectorAll(".product-card");

    let visibleProducts = 0;

    products.forEach((product) => {

        const name =
            product.querySelector("h3")
                ?.textContent
                .toLowerCase() || "";

        const category =
            product.dataset.category
                ?.toLowerCase() || "";

        const matches =
            !query ||
            name.includes(query) ||
            category.includes(query);

        if (matches) {

            product.style.display = "";

            visibleProducts++;

        } else {

            product.style.display = "none";

        }

    });

    if (emptyMessage) {

        emptyMessage.style.display =
            visibleProducts === 0
                ? "block"
                : "none";

    }

}


/* =====================================================
   CATEGORIES
===================================================== */

function setupCategories() {

    const categoryButtons =
        document.querySelectorAll(".category-card");

    categoryButtons.forEach((button) => {

        button.addEventListener("click", () => {

            const category =
                button.dataset.category;

            state.activeCategory = category;

            filterByCategory(category);

        });

    });

}


function filterByCategory(category) {

    const products =
        productsGrid.querySelectorAll(".product-card");

    let visibleProducts = 0;

    products.forEach((product) => {

        const productCategory =
            product.dataset.category;

        if (productCategory === category) {

            product.style.display = "";

            visibleProducts++;

        } else {

            product.style.display = "none";

        }

    });

    if (emptyMessage) {

        emptyMessage.style.display =
            visibleProducts === 0
                ? "block"
                : "none";

    }

    document
        .getElementById("produits")
        ?.scrollIntoView({
            behavior: "smooth"
        });

}


/* =====================================================
   CART
===================================================== */


async function showVariantSelector(productId, productName) {

    const { data: variants, error } = await supabaseClient
        .from("product_variants")
        .select(`
            id,
            attributes,
            price,
            compare_at_price,
            currency,
            stock_quantity,
            status
        `)
        .eq("product_id", productId)
        .eq("status", "active")
        .order("created_at", { ascending: true });

    if (error) {
        console.error("Erreur chargement variantes :", error);
        showModal(`
            <h2>Erreur</h2>
            <p>Impossible de charger les variantes du produit.</p>
            <button class="btn btn-primary" onclick="closeModal()">
                Fermer
            </button>
        `);
        return;
    }

    if (!variants || variants.length === 0) {
        await addProductToSupabaseCart(productId, productName);
        return;
    }

    const attributeNames = [];

    variants.forEach(variant => {
        Object.keys(variant.attributes || {}).forEach(name => {
            if (!attributeNames.includes(name)) {
                attributeNames.push(name);
            }
        });
    });

    const selections = {};

    const optionsHTML = attributeNames.map(name => {

        const values = [];

        variants.forEach(variant => {
            const value = variant.attributes?.[name];

            if (value !== undefined && !values.includes(value)) {
                values.push(value);
            }
        });

        return `
            <div class="variant-selector-group">
                <label>
                    <strong>${escapeHTML(name)}</strong>
                </label>

                <select
                    class="variant-selector"
                    data-attribute="${escapeHTML(name)}"
                >
                    <option value="">Choisir...</option>

                    ${values.map(value => `
                        <option value="${escapeHTML(value)}">
                            ${escapeHTML(value)}
                        </option>
                    `).join("")}
                </select>
            </div>
        `;
    }).join("");

    showModal(`
        <div class="variant-selector-modal">

            <h2>${escapeHTML(productName)}</h2>

            <p>
                Choisissez votre variante :
            </p>

            ${optionsHTML}

            <div id="selectedVariantInfo"></div>

            <button
                class="btn btn-primary"
                id="confirmVariantBtn"
            >
                Ajouter au panier 🛒
            </button>

            <button
                class="btn secondary"
                onclick="closeModal()"
            >
                Annuler
            </button>

        </div>
    `);

    const selectorElements = [
        ...document.querySelectorAll(".variant-selector")
    ];

    const updateSelectedVariant = () => {

        selectorElements.forEach(select => {
            selections[select.dataset.attribute] = select.value;
        });

        const selectedVariant = variants.find(variant => {

            return attributeNames.every(name =>
                variant.attributes?.[name] === selections[name]
            );

        });

        const info = document.getElementById("selectedVariantInfo");

        if (!info) return;

        if (!selectedVariant) {
            info.innerHTML = `
                <p class="form-help">
                    Sélectionnez toutes les options.
                </p>
            `;
            return;
        }

        if (Number(selectedVariant.stock_quantity) <= 0) {
            info.innerHTML = `
                <p>
                    <strong>Rupture de stock</strong>
                </p>
            `;
            return;
        }

        info.innerHTML = `
            <p>
                Prix :
                <strong>
                    ${Number(selectedVariant.price).toFixed(2)}
                    ${escapeHTML(selectedVariant.currency || "")}
                </strong>
            </p>

            <p>
                Stock disponible :
                ${selectedVariant.stock_quantity}
            </p>
        `;
    };

    selectorElements.forEach(select => {
        select.addEventListener("change", updateSelectedVariant);
    });

    document
        .getElementById("confirmVariantBtn")
        .addEventListener("click", async () => {

            selectorElements.forEach(select => {
                selections[select.dataset.attribute] = select.value;
            });

            const selectedVariant = variants.find(variant =>
                attributeNames.every(name =>
                    variant.attributes?.[name] === selections[name]
                )
            );

            if (!selectedVariant) {
                alert("Veuillez sélectionner toutes les options.");
                return;
            }

            if (Number(selectedVariant.stock_quantity) <= 0) {
                alert("Cette variante est en rupture de stock.");
                return;
            }

            closeModal();

            await addProductToSupabaseCart(
                productId,
                productName,
                selectedVariant
            );
        });
}

function setupCartButtons() {

    const buttons =
        document.querySelectorAll(".add-cart");

    buttons.forEach((button) => {

        // Évite d'attacher deux fois le même événement
        if (button.dataset.cartReady === "true") {
            return;
        }

        button.dataset.cartReady = "true";

        button.addEventListener("click", async () => {

            const productId =
                button.dataset.productId;

            const productName =
                button.dataset.product;

            if (!productId) {

                console.error(
                    "❌ ID produit Supabase manquant."
                );

                return;
            }

            await showVariantSelector(
                productId,
                productName
            );

        });

    });

}


function updateCartCounter() {

    if (!cartCount) return;

    const total =
        state.cart.reduce(
            (sum, item) =>
                sum + item.quantity,
            0
        );

    cartCount.textContent = total;

}


/* =====================================================
   LOCAL STORAGE
===================================================== */

async function loadCartFromSupabase() {

    try {

        const user = await getCurrentUser();

        if (!user) {

            state.cart = [];

            updateCartCounter();

            console.log(
                "ℹ️ Aucun utilisateur connecté : panier Supabase non chargé."
            );

            return;

        }

        const {
            data: cart,
            error: cartError
        } = await supabaseClient
            .from("carts")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (cartError) {
            throw cartError;
        }

        if (!cart) {

            state.cart = [];

            updateCartCounter();

            console.log(
                "ℹ️ Aucun panier Supabase trouvé pour cet utilisateur."
            );

            return;

        }

        const {
            data: items,
            error: itemsError
        } = await supabaseClient
            .from("cart_items")
            .select(`
                id,
                product_id,
                variant_id,
                quantity,
                products (
                    id,
                    name,
                    price,
                    currency,
                    store_id
                ),
                product_variants (
                    id,
                    attributes,
                    price,
                    currency,
                    image_url
                )
            `)
            .eq("cart_id", cart.id);

        if (itemsError) {
            throw itemsError;
        }

        state.cart = (items || [])
            .filter(item => item.products)
            .map(item => ({
                id: item.products.id,
                name: item.products.name,
                store_id: item.products.store_id,
                price: item.product_variants
                    ? Number(item.product_variants.price || 0)
                    : Number(item.products.price || 0),
                currency: item.product_variants
                    ? (item.product_variants.currency || "USD")
                    : (item.products.currency || "USD"),
                variant_id: item.variant_id || null,
                variant_attributes: item.product_variants
                    ? (item.product_variants.attributes || {})
                    : {},
                variant_image_url: item.product_variants
                    ? (item.product_variants.image_url || null)
                    : null,
                quantity: Number(item.quantity || 0)
            }));

        updateCartCounter();

        console.log(
            "✅ Panier chargé depuis Supabase :",
            state.cart
        );

    } catch (error) {

        console.error(
            "❌ Impossible de charger le panier Supabase :",
            error
        );

        state.cart = [];

        updateCartCounter();

    }

}


/* =====================================================
   CART MODAL
===================================================== */

cartButton?.addEventListener("click", () => {

    showCart();

});


function showCart() {

    if (state.cart.length === 0) {

        showModal(`
            <h2>Votre panier</h2>

            <p>
                Votre panier est actuellement vide.
            </p>

            <br>

            <button
                class="btn btn-primary"
                onclick="closeModal()"
            >
                Découvrir les produits
            </button>
        `);

        return;

    }


    const total =
        state.cart.reduce(
            (sum, item) =>
                sum + item.price * item.quantity,
            0
        );


    const itemsHTML =
        state.cart.map((item, index) => {

            return `
                <div
                    style="
                        display:flex;
                        justify-content:space-between;
                        gap:15px;
                        padding:12px 0;
                        border-bottom:1px solid #e5e7eb;
                    "
                >

                    <div>
                        <strong>
                            ${escapeHTML(item.name)}
                        </strong>

                        ${
                            item.variant_id &&
                            item.variant_attributes &&
                            Object.keys(item.variant_attributes).length
                                ? `
                                    <br>
                                    <small style="color:#666;">
                                        Variante :
                                        ${escapeHTML(
                                            Object.entries(item.variant_attributes)
                                                .map(([name, value]) => `${name}: ${value}`)
                                                .join(" · ")
                                        )}
                                    </small>
                                  `
                                : ""
                        }

                        <br>

                        <small>
                            ${item.quantity} × ${item.price} ${escapeHTML(item.currency || "USD")}
                        </small>
                    </div>

                    <button
                        onclick="removeFromCart(${index})"
                        style="
                            border:0;
                            background:none;
                            color:#dc2626;
                        "
                    >
                        Supprimer
                    </button>

                </div>
            `;

        }).join("");


    showModal(`
        <h2>Votre panier</h2>

        <div>
            ${itemsHTML}
        </div>

        <div
            style="
                display:flex;
                justify-content:space-between;
                margin-top:20px;
                font-size:20px;
                font-weight:800;
            "
        >
            <span>Total</span>

            <span>${getCartCurrencies().length > 1 ? "Devises mélangées" : total.toFixed(2) + " " + escapeHTML(getCartCurrencies()[0] || "USD")}</span>
        </div>

        <br>

        <button
            class="btn btn-primary"
            style="width:100%"
            onclick="checkout()"
        >
            Passer la commande
        </button>
    `);

}


async function removeFromCart(index) {

    try {

        const item = state.cart[index];

        if (!item) {
            return;
        }

        const user = await getCurrentUser();

        if (!user) {

            console.error(
                "❌ Utilisateur non connecté."
            );

            return;
        }

        const {
            data: cart,
            error: cartError
        } = await supabaseClient
            .from("carts")
            .select("id")
            .eq("user_id", user.id)
            .maybeSingle();

        if (cartError) {
            throw cartError;
        }

        if (!cart) {

            console.error(
                "❌ Panier Supabase introuvable."
            );

            return;
        }

        const {
            error: deleteError
        } = await supabaseClient
            .from("cart_items")
            .delete()
            .eq("cart_id", cart.id)
            .eq("product_id", item.id)
            .filter("variant_id", item.variant_id ? "eq" : "is", item.variant_id || null);

        if (deleteError) {
            throw deleteError;
        }

        state.cart.splice(index, 1);

        updateCartCounter();

        console.log(
            "✅ Produit supprimé du panier Supabase :",
            item.id
        );

        showCart();

    } catch (error) {

        console.error(
            "❌ Erreur suppression panier Supabase :",
            error
        );

    }

}


async function confirmCheckoutAddress() {
    const selected = document.querySelector('input[name="checkoutAddress"]:checked');
    if (!selected) return alert("Veuillez sélectionner une adresse.");
    const user = await getCurrentUser();
    if (!user) return;
    const { data: address, error } = await supabaseClient.from("addresses").select("id").eq("id", selected.value).eq("user_id", user.id).single();
    if (error || !address) return alert("Cette adresse n’est pas valide.");
    window.zandoCheckoutAddressId = address.id;
    window.zandoCheckoutAddressConfirmed = true;
    closeModal();
    await checkout();
}

async function showCheckoutAddressSelection(user) {
    const { data: addresses, error } = await supabaseClient.from("addresses").select("id, full_name, phone, address_line1, address_line2, city, region, postal_code, is_default").eq("user_id", user.id).order("is_default", { ascending: false }).order("created_at", { ascending: false });
    if (error) { console.error(error); alert("Impossible de charger vos adresses."); return; }
    if (!addresses || addresses.length === 0) { showModal(`<h2>Adresse de livraison 📍</h2><p>Ajoutez une adresse avant de passer votre commande.</p><button class="btn btn-primary" style="width:100%;" onclick="closeModal(); showAddressManager();">📍 Ajouter une adresse</button>`); return; }
    showModal(`<h2>Adresse de livraison 📍</h2><p>Choisissez l’adresse à utiliser pour cette commande.</p><div id="checkoutAddresses"></div><button class="btn btn-primary" style="width:100%;margin-top:10px;" onclick="confirmCheckoutAddress()">Continuer avec cette adresse</button><button class="btn btn-primary" style="width:100%;margin-top:10px;" onclick="closeModal()">Annuler</button>`);
    document.getElementById("checkoutAddresses").innerHTML = addresses.map((address, index) => {
        const fullAddress = [address.address_line1, address.address_line2, address.city, address.region, address.postal_code].filter(Boolean).join(", ");
        return `<label style="display:block;padding:14px;margin-bottom:10px;border:1px solid #e2e8f0;border-radius:12px;cursor:pointer;"><input type="radio" name="checkoutAddress" value="${address.id}" ${index === 0 ? "checked" : ""} style="margin-right:8px;"><strong>${escapeHTML(address.full_name || "")}</strong>${address.is_default ? " ⭐" : ""}<div style="margin-top:6px;color:#475569;">📞 ${escapeHTML(address.phone || "")}<br>📍 ${escapeHTML(fullAddress)}</div></label>`;
    }).join("");
}

function checkoutErrorMessage(error) {
    const raw = String(error?.message || "");
    const sep = raw.indexOf(":");
    const code = (sep === -1 ? raw : raw.slice(0, sep)).trim();
    const detail = sep === -1 ? "" : raw.slice(sep + 1).trim();
    const name = detail ? ` « ${detail} »` : "";

    const messages = {
        STORE_NOT_ACTIVE: `La boutique de l'article${name} n'est plus disponible. Retirez-le de votre panier.`,
        PRODUCT_NOT_ACTIVE: `L'article${name} n'est plus disponible. Retirez-le de votre panier.`,
        PRODUCT_NOT_FOUND: "Un article de votre panier n'existe plus. Retirez-le puis réessayez.",
        VARIANT_NOT_ACTIVE: "Une variante de votre panier n'est plus disponible. Retirez-la puis réessayez.",
        VARIANT_NOT_FOUND: "Une variante de votre panier n'existe plus. Retirez-la puis réessayez.",
        INSUFFICIENT_STOCK: `Stock insuffisant pour l'article${name}.`,
        INSUFFICIENT_VARIANT_STOCK: `Stock insuffisant pour l'article${name}.`,
        MIXED_CURRENCIES: "Votre panier mélange plusieurs devises. Passez une commande par devise.",
        INVALID_ADDRESS: "Adresse de livraison invalide. Choisissez une adresse puis réessayez.",
        INVALID_CART_ITEM: "Un article du panier est invalide. Retirez-le puis réessayez.",
        EMPTY_CART: "Votre panier est vide.",
        AUTH_REQUIRED: "Veuillez vous connecter pour commander."
    };

    return messages[code] || error?.message || error?.details || "Erreur inconnue";
}

function getCartCurrencies() {
    return [...new Set(state.cart.map(item => item.currency || "USD"))];
}

async function checkout() {

    if (getCartCurrencies().length > 1) {
        showModal(`
            <h2>Devises différentes ⚠️</h2>
            <p>
                Votre panier mélange plusieurs devises
                (${getCartCurrencies().map(c => escapeHTML(c)).join(", ")}).
                Passez une commande par devise : retirez les articles
                d'une des devises, puis recommencez.
            </p>
            <br>
            <button class="btn btn-primary" onclick="showCart()">
                Retour au panier
            </button>
        `);
        return;
    }

    if (!state.cart.length) {

        showModal(`
            <h2>Panier vide 🛒</h2>
            <p>Ajoutez au moins un produit avant de passer la commande.</p>
            <br>
            <button
                class="btn btn-primary"
                onclick="closeModal()"
            >
                Fermer
            </button>
        `);

        return;
    }

    const user = await getCurrentUser();

    if (!user) {

        showModal(`
            <h2>Connexion nécessaire 👤</h2>
            <p>Connectez-vous pour passer votre commande.</p>
            <br>
            <button
                class="btn btn-primary"
                onclick="closeModal()"
            >
                Fermer
            </button>
        `);

        return;
    }

    if (!window.zandoCheckoutAddressConfirmed) {
        await showCheckoutAddressSelection(user);
        return;
    }

    try {

        const orderItemsPayload = state.cart.map(item => ({
            product_id: item.id,
            variant_id: item.variant_id || null,
            quantity: Number(item.quantity || 0)
        }));

        const {
            data: orderId,
            error: orderError
        } = await supabaseClient.rpc(
            "create_order_atomic",
            {
                p_address_id: window.zandoCheckoutAddressId || null,
                p_items: orderItemsPayload
            }
        );

        if (orderError) {
            throw orderError;
        }

        const {
            data: order,
            error: orderFetchError
        } = await supabaseClient
            .from("orders")
            .select("id, total, currency")
            .eq("id", orderId)
            .single();

        if (orderFetchError) {
            throw orderFetchError;
        }

        console.log(
            "✅ Commande Zando créée :",
            order.id
        );

        window.zandoCheckoutAddressId = null;
        window.zandoCheckoutAddressConfirmed = false;

        // Vide aussi le panier en base (sinon les articles reviennent au rechargement)
        try {
            const { data: ownCart } = await supabaseClient
                .from("carts")
                .select("id")
                .eq("user_id", user.id)
                .maybeSingle();

            if (ownCart) {
                await supabaseClient
                    .from("cart_items")
                    .delete()
                    .eq("cart_id", ownCart.id);
            }
        } catch (cleanupError) {
            console.error("❌ Nettoyage du panier :", cleanupError);
        }

        state.cart = [];

        updateCartCounter();

        showModal(`
            <div class="modal-success">

                <h2>Commande enregistrée 🎉</h2>

                <p>
                    Votre commande a été enregistrée
                    avec succès.
                </p>

                <p>
                    <strong>
                        Total : ${Number(order.total || 0).toFixed(2)} ${escapeHTML(order.currency || "")}
                    </strong>
                </p>

                <p>
                    Référence :
                    <strong>${escapeHTML(order.id)}</strong>
                </p>

                <br>

                <button
                    class="btn btn-primary"
                    onclick="closeModal()"
                >
                    Continuer
                </button>

            </div>
        `);

    } catch (error) {

        console.error(
            "❌ Erreur création commande Zando :",
            error
        );

        showModal(`
            <h2>Erreur de commande ❌</h2>

            <p>
                Impossible d'enregistrer votre commande.
            </p>

            <p style="font-size:0.85rem;opacity:0.8;word-break:break-word;">
                ${escapeHTML(checkoutErrorMessage(error))}
            </p>

            <p>
                Veuillez réessayer.
            </p>

            <br>

            <button
                class="btn btn-primary"
                onclick="closeModal()"
            >
                Fermer
            </button>
        `);

    }

}

/* =====================================================
   ACCOUNT — SUPABASE AUTH
===================================================== */

async function setupAccount() {

    if (!accountButton) return;

    accountButton.addEventListener("click", async () => {

        const user = await getCurrentUser();

        if (!user) {
            showLoginForm();
            return;
        }

        try {

            const {
                data: profile,
                error
            } = await supabaseClient
                .from("profiles")
                .select("full_name, phone, role")
                .eq("id", user.id)
                .maybeSingle();

            if (error) {
                throw error;
            }

            const name =
                profile?.full_name || "";

            const phone =
                profile?.phone || "";

            const role =
                profile?.role || "customer";

            showAccountView(
                user.email || "Utilisateur Zando",
                name,
                phone,
                role
            );

        } catch (error) {

            console.error(
                "❌ Erreur chargement profil :",
                error
            );

            showModal(`
                <h2>Mon compte 👤</h2>

                <p>
                    Impossible de charger vos informations.
                </p>

                <p style="color:#dc2626;">
                    ${escapeHTML(error.message || "Erreur inconnue.")}
                </p>

                <button
                    class="btn btn-primary"
                    style="width:100%;"
                    onclick="closeModal()"
                >
                    Fermer
                </button>
            `);

        }

    });

}


function showAccountView(email, name, phone, role) {

    const roleLabel =
        role === "seller"
            ? "Vendeur"
            : role === "admin"
                ? "Administrateur"
                : "Client";

    showModal(`
        <h2>Mon compte 👤</h2>

        <p style="color:#64748b;">
            Gérez vos informations personnelles.
        </p>

        <div style="
            margin-top:18px;
            padding:16px;
            background:#f8fafc;
            border-radius:12px;
        ">

            <label style="
                display:block;
                font-weight:700;
                margin-bottom:6px;
            ">
                Nom complet
            </label>

            <input
                type="text"
                id="accountName"
                value="${escapeHTML(name)}"
                placeholder="Votre nom complet"
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:15px;
                "
            >

            <label style="
                display:block;
                font-weight:700;
                margin-bottom:6px;
            ">
                Numéro de téléphone
            </label>

            <input
                type="tel"
                id="accountPhone"
                value="${escapeHTML(phone)}"
                placeholder="+243 8XX XXX XXX"
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:15px;
                "
            >

            <label style="
                display:block;
                font-weight:700;
                margin-bottom:6px;
            ">
                Adresse e-mail
            </label>

            <input
                type="email"
                value="${escapeHTML(email)}"
                disabled
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #e5e7eb;
                    border-radius:9px;
                    background:#f1f5f9;
                    color:#64748b;
                "
            >

            <p style="
                margin:12px 0 0;
                color:#64748b;
                font-size:13px;
            ">
                Type de compte :
                <strong>${escapeHTML(roleLabel)}</strong>
            </p>

        </div>

        <p
            id="accountMessage"
            style="margin-top:12px;"
        ></p>

        <button
            class="btn btn-primary"
            style="width:100%; margin-top:8px;"
            onclick="saveAccountProfile()"
        >
            💾 Enregistrer les modifications
        </button>


        <button
            class="btn btn-primary"
            style="width:100%; margin-top:10px;"
            onclick="showAddressManager()"
        >
            📍 Mes adresses
        </button>

        <button
            class="btn btn-primary"
            style="width:100%; margin-top:10px;"
            onclick="window.location.href='orders.html'"
        >
            📦 Mes commandes
        </button>

        <button
            class="btn btn-primary"
            style="width:100%; margin-top:10px;"
            onclick="logoutZando()"
        >
            🚪 Se déconnecter
        </button>
    `);

}


/* =====================================================
   CUSTOMER ADDRESSES
===================================================== */


async function showAddressManager() {

    showModal(`
        <h2>Mes adresses 📍</h2>

        <p style="color:#64748b;">
            Gérez vos adresses de livraison.
        </p>

        <div id="addressesMessage" style="margin-top:12px;"></div>

        <div
            id="addressesList"
            style="margin-top:16px;"
        >
            Chargement...
        </div>

        <button
            class="btn btn-primary"
            style="width:100%; margin-top:16px;"
            onclick="showAddressForm()"
        >
            ➕ Ajouter une adresse
        </button>

        <button
            class="btn btn-primary"
            style="width:100%; margin-top:10px;"
            onclick="closeModal()"
        >
            Fermer
        </button>
    `);

    await loadAddresses();

}


async function loadAddresses() {

    const container =
        document.getElementById("addressesList");

    const message =
        document.getElementById("addressesMessage");

    if (!container) return;

    container.innerHTML = "Chargement...";

    try {

        const user = await getCurrentUser();

        if (!user) {
            throw new Error("Vous devez être connecté.");
        }

        const {
            data,
            error
        } = await supabaseClient
            .from("addresses")
            .select(`
                id,
                full_name,
                phone,
                address_line1,
                address_line2,
                city,
                region,
                country,
                postal_code,
                is_default
            `)
            .eq("user_id", user.id)
            .order("is_default", { ascending: false })
            .order("created_at", { ascending: false });

        if (error) {
            throw error;
        }

        if (!data || data.length === 0) {

            container.innerHTML = `
                <div style="
                    padding:18px;
                    text-align:center;
                    background:#f8fafc;
                    border-radius:12px;
                    color:#64748b;
                ">
                    <div style="font-size:30px;">📍</div>
                    <p style="margin:8px 0 0;">
                        Vous n'avez encore aucune adresse.
                    </p>
                </div>
            `;

            return;
        }

        container.innerHTML = data.map(address => {

            const fullAddress = [
                address.address_line1,
                address.address_line2,
                address.city,
                address.region,
                address.postal_code
            ]
                .filter(Boolean)
                .join(", ");

            return `
                <div style="
                    padding:16px;
                    margin-bottom:12px;
                    border:1px solid ${address.is_default ? "#2563eb" : "#e2e8f0"};
                    border-radius:12px;
                    background:${address.is_default ? "#eff6ff" : "#ffffff"};
                ">

                    <div style="
                        display:flex;
                        justify-content:space-between;
                        gap:10px;
                        align-items:flex-start;
                    ">

                        <strong>
                            ${escapeHTML(address.full_name || "")}
                        </strong>

                        ${
                            address.is_default
                                ? `
                                    <span style="
                                        background:#dbeafe;
                                        color:#1d4ed8;
                                        padding:4px 8px;
                                        border-radius:999px;
                                        font-size:12px;
                                        font-weight:700;
                                    ">
                                        Adresse par défaut
                                    </span>
                                `
                                : ""
                        }

                    </div>

                    <div style="
                        margin-top:8px;
                        color:#475569;
                        line-height:1.5;
                    ">
                        📞 ${escapeHTML(address.phone || "")}<br>
                        📍 ${escapeHTML(fullAddress)}
                    </div>

                    <div style="
                        display:flex;
                        gap:8px;
                        margin-top:14px;
                        flex-wrap:wrap;
                    ">

                        <button
                            class="btn btn-primary"
                            onclick='showAddressForm(${JSON.stringify(address).replace(/'/g, "&#39;")})'
                        >
                            ✏️ Modifier
                        </button>

                        ${
                            !address.is_default
                                ? `
                                    <button
                                        class="btn btn-primary"
                                        onclick="setDefaultAddress('${address.id}')"
                                    >
                                        ⭐ Par défaut
                                    </button>
                                `
                                : ""
                        }

                        <button
                            class="btn btn-primary"
                            onclick="deleteAddress('${address.id}')"
                        >
                            🗑️ Supprimer
                        </button>

                    </div>

                </div>
            `;

        }).join("");

    } catch (error) {

        console.error(
            "❌ Erreur chargement adresses :",
            error
        );

        container.innerHTML = `
            <p style="color:#dc2626;">
                ❌ ${escapeHTML(
                    error.message ||
                    "Impossible de charger vos adresses."
                )}
            </p>
        `;

        if (message) {
            message.textContent = "";
        }

    }

}


function showAddressForm(address = null) {

    const isEdit = Boolean(address);

    showModal(`
        <h2>
            ${isEdit ? "Modifier l'adresse ✏️" : "Ajouter une adresse 📍"}
        </h2>

        <p style="color:#64748b;">
            ${
                isEdit
                    ? "Modifiez les informations de cette adresse."
                    : "Ajoutez une adresse pour vos prochaines livraisons."
            }
        </p>

        <div style="
            margin-top:18px;
            padding:16px;
            background:#f8fafc;
            border-radius:12px;
        ">

            <label style="display:block; font-weight:700; margin-bottom:6px;">
                Nom complet
            </label>

            <input
                type="text"
                id="addressFullName"
                value="${escapeHTML(address?.full_name || "")}"
                placeholder="Nom du destinataire"
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:14px;
                "
            >

            <label style="display:block; font-weight:700; margin-bottom:6px;">
                Téléphone
            </label>

            <input
                type="tel"
                id="addressPhone"
                value="${escapeHTML(address?.phone || "")}"
                placeholder="+243 8XX XXX XXX"
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:14px;
                "
            >

            <label style="display:block; font-weight:700; margin-bottom:6px;">
                Adresse
            </label>

            <input
                type="text"
                id="addressLine1"
                value="${escapeHTML(address?.address_line1 || "")}"
                placeholder="Avenue, numéro, quartier..."
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:14px;
                "
            >

            <label style="display:block; font-weight:700; margin-bottom:6px;">
                Complément d'adresse
            </label>

            <input
                type="text"
                id="addressLine2"
                value="${escapeHTML(address?.address_line2 || "")}"
                placeholder="Référence, bâtiment, commune..."
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:14px;
                "
            >

            <label style="display:block; font-weight:700; margin-bottom:6px;">
                Ville
            </label>

            <input
                type="text"
                id="addressCity"
                value="${escapeHTML(address?.city || "")}"
                placeholder="Kinshasa"
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:14px;
                "
            >

            <label style="display:block; font-weight:700; margin-bottom:6px;">
                Région / Province
            </label>

            <input
                type="text"
                id="addressRegion"
                value="${escapeHTML(address?.region || "")}"
                placeholder="Kinshasa"
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:14px;
                "
            >

            <label style="display:block; font-weight:700; margin-bottom:6px;">
                Code postal
            </label>

            <input
                type="text"
                id="addressPostalCode"
                value="${escapeHTML(address?.postal_code || "")}"
                placeholder="Optionnel"
                style="
                    width:100%;
                    box-sizing:border-box;
                    padding:12px;
                    border:1px solid #d1d5db;
                    border-radius:9px;
                    margin-bottom:14px;
                "
            >

            <label style="
                display:flex;
                align-items:center;
                gap:8px;
                font-weight:700;
            ">
                <input
                    type="checkbox"
                    id="addressDefault"
                    ${address?.is_default ? "checked" : ""}
                >
                Définir comme adresse par défaut
            </label>

        </div>

        <p id="addressFormMessage" style="margin-top:12px;"></p>

        <button
            class="btn btn-primary"
            style="width:100%; margin-top:8px;"
            onclick="saveAddress(${address ? `'${address.id}'` : "null"})"
        >
            💾 Enregistrer l'adresse
        </button>

        <button
            class="btn btn-primary"
            style="width:100%; margin-top:10px;"
            onclick="showAddressManager()"
        >
            ← Retour à mes adresses
        </button>
    `);

}


async function saveAddress(addressId = null) {

    const message =
        document.getElementById("addressFormMessage");

    const fullName =
        document.getElementById("addressFullName")?.value.trim();

    const phone =
        document.getElementById("addressPhone")?.value.trim();

    const addressLine1 =
        document.getElementById("addressLine1")?.value.trim();

    const addressLine2 =
        document.getElementById("addressLine2")?.value.trim();

    const city =
        document.getElementById("addressCity")?.value.trim();

    const region =
        document.getElementById("addressRegion")?.value.trim();

    const postalCode =
        document.getElementById("addressPostalCode")?.value.trim();

    const isDefault =
        document.getElementById("addressDefault")?.checked || false;

    if (!fullName || !phone || !addressLine1 || !city) {

        if (message) {
            message.textContent =
                "❌ Le nom, le téléphone, l'adresse et la ville sont obligatoires.";
        }

        return;
    }

    if (message) {
        message.textContent =
            "Enregistrement en cours...";
    }

    try {

        const user = await getCurrentUser();

        if (!user) {
            throw new Error("Vous devez être connecté.");
        }

        const payload = {
            user_id: user.id,
            full_name: fullName,
            phone: phone,
            address_line1: addressLine1,
            address_line2: addressLine2 || null,
            city: city,
            region: region || null,
            country: "CD",
            postal_code: postalCode || null,
            is_default: isDefault
        };

        /*
         * Si cette adresse devient l'adresse par défaut,
         * on retire d'abord ce statut aux autres adresses.
         */
        if (isDefault) {

            const {
                error: defaultError
            } = await supabaseClient
                .from("addresses")
                .update({
                    is_default: false
                })
                .eq("user_id", user.id);

            if (defaultError) {
                throw defaultError;
            }

        }

        let result;

        if (addressId) {

            result = await supabaseClient
                .from("addresses")
                .update(payload)
                .eq("id", addressId)
                .eq("user_id", user.id);

        } else {

            result = await supabaseClient
                .from("addresses")
                .insert(payload);

        }

        if (result.error) {
            throw result.error;
        }

        showAddressManager();

    } catch (error) {

        console.error(
            "❌ Erreur enregistrement adresse :",
            error
        );

        if (message) {
            message.textContent =
                "❌ " + (
                    error.message ||
                    "Impossible d'enregistrer cette adresse."
                );
        }

    }

}


async function setDefaultAddress(addressId) {

    try {

        const user = await getCurrentUser();

        if (!user) {
            throw new Error("Vous devez être connecté.");
        }

        const {
            error: resetError
        } = await supabaseClient
            .from("addresses")
            .update({
                is_default: false
            })
            .eq("user_id", user.id);

        if (resetError) {
            throw resetError;
        }

        const {
            error
        } = await supabaseClient
            .from("addresses")
            .update({
                is_default: true
            })
            .eq("id", addressId)
            .eq("user_id", user.id);

        if (error) {
            throw error;
        }

        await loadAddresses();

    } catch (error) {

        console.error(
            "❌ Erreur adresse par défaut :",
            error
        );

        const message =
            document.getElementById("addressesMessage");

        if (message) {
            message.textContent =
                "❌ " + (
                    error.message ||
                    "Impossible de définir cette adresse par défaut."
                );
        }

    }

}


async function deleteAddress(addressId) {

    showModal(`
        <h2>Supprimer cette adresse ? 🗑️</h2>

        <p style="
            color:#64748b;
            line-height:1.5;
        ">
            Cette adresse sera définitivement supprimée de votre compte.
        </p>

        <div style="
            display:flex;
            gap:10px;
            margin-top:20px;
        ">

            <button
                class="btn btn-primary"
                style="flex:1;"
                onclick="showAddressManager()"
            >
                Annuler
            </button>

            <button
                class="btn btn-primary"
                style="
                    flex:1;
                    background:#dc2626;
                    border-color:#dc2626;
                "
                onclick="confirmDeleteAddress('${addressId}')"
            >
                🗑️ Supprimer
            </button>

        </div>
    `);

}


async function confirmDeleteAddress(addressId) {

    try {

        const user = await getCurrentUser();

        if (!user) {
            throw new Error("Vous devez être connecté.");
        }

        const {
            error
        } = await supabaseClient
            .from("addresses")
            .delete()
            .eq("id", addressId)
            .eq("user_id", user.id);

        if (error) {
            throw error;
        }

        showAddressManager();

    } catch (error) {

        console.error(
            "❌ Erreur suppression adresse :",
            error
        );

        showModal(`
            <h2>Erreur</h2>

            <p style="color:#dc2626;">
                ❌ ${escapeHTML(
                    error.message ||
                    "Impossible de supprimer cette adresse."
                )}
            </p>

            <button
                class="btn btn-primary"
                style="width:100%; margin-top:15px;"
                onclick="showAddressManager()"
            >
                Fermer
            </button>
        `);

    }

}





async function saveAccountProfile() {

    const name =
        document.getElementById("accountName")?.value.trim();

    const phone =
        document.getElementById("accountPhone")?.value.trim();

    const message =
        document.getElementById("accountMessage");

    if (!name || !phone) {

        if (message) {
            message.textContent =
                "❌ Le nom et le numéro de téléphone sont obligatoires.";
        }

        return;
    }

    if (message) {
        message.textContent =
            "Enregistrement en cours...";
    }

    try {

        const user = await getCurrentUser();

        if (!user) {
            throw new Error(
                "Vous devez être connecté."
            );
        }

        const {
            error
        } = await supabaseClient
            .from("profiles")
            .update({
                full_name: name,
                phone: phone,
                updated_at: new Date().toISOString()
            })
            .eq("id", user.id);

        if (error) {
            throw error;
        }

        if (message) {
            message.textContent =
                "✅ Informations mises à jour avec succès.";
        }

    } catch (error) {

        console.error(
            "❌ Erreur mise à jour profil :",
            error
        );

        if (message) {
            message.textContent =
                "❌ " + (
                    error.message ||
                    "Impossible de mettre à jour vos informations."
                );
        }

    }

}


/* =====================================================
   LOGIN FORM
===================================================== */


function showRegisterForm() {

    showModal(`
        <h2>Créer votre compte Zando 🛍️</h2>

        <p>
            Rejoignez Zando pour commander plus facilement.
        </p>

        <form id="registerForm">

            <label>Nom complet</label>

            <input
                type="text"
                id="registerName"
                required
                autocomplete="name"
                placeholder="Votre nom complet"
                style="
                    width:100%;
                    padding:12px;
                    margin:8px 0 15px;
                    border:1px solid #d1d5db;
                    border-radius:8px;
                "
            >

            <label>Numéro de téléphone</label>
            <small style="display:block;margin:-8px 0 12px;color:#64748b;">
                La vérification par SMS sera activée ultérieurement.
            </small>

            <input
                type="tel"
                id="registerPhone"
                required
                autocomplete="tel"
                placeholder="+243 8XX XXX XXX"
                style="
                    width:100%;
                    padding:12px;
                    margin:8px 0 15px;
                    border:1px solid #d1d5db;
                    border-radius:8px;
                "
            >

            <label>Adresse e-mail</label>

            <input
                type="email"
                id="registerEmail"
                required
                autocomplete="email"
                placeholder="vous@exemple.com"
                style="
                    width:100%;
                    padding:12px;
                    margin:8px 0 15px;
                    border:1px solid #d1d5db;
                    border-radius:8px;
                "
            >

            <label>Mot de passe</label>

            <input
                type="password"
                id="registerPassword"
                required
                minlength="6"
                autocomplete="new-password"
                placeholder="Minimum 6 caractères"
                style="
                    width:100%;
                    padding:12px;
                    margin:8px 0 15px;
                    border:1px solid #d1d5db;
                    border-radius:8px;
                "
            >

            <label>Confirmer le mot de passe</label>

            <input
                type="password"
                id="registerPasswordConfirm"
                required
                minlength="6"
                autocomplete="new-password"
                placeholder="Confirmez votre mot de passe"
                style="
                    width:100%;
                    padding:12px;
                    margin:8px 0 15px;
                    border:1px solid #d1d5db;
                    border-radius:8px;
                "
            >

            <button
                type="submit"
                class="btn btn-primary"
                style="width:100%"
            >
                Créer mon compte
            </button>

        </form>

        <p
            id="registerMessage"
            style="margin-top:15px;"
        ></p>

        <button
            type="button"
            onclick="showLoginForm()"
            style="
                margin-top:10px;
                border:0;
                background:none;
                color:#2563eb;
                font-weight:800;
                cursor:pointer;
                font-size:14px;
            "
        >
            J'ai déjà un compte
        </button>
    `);

    const form =
        document.getElementById("registerForm");

    form?.addEventListener(
        "submit",
        registerZando
    );

}


async function registerZando(event) {

    event.preventDefault();

    const name =
        document.getElementById("registerName")?.value.trim();

    const phone =
        document.getElementById("registerPhone")?.value.trim();

    const email =
        document.getElementById("registerEmail")?.value.trim();

    const password =
        document.getElementById("registerPassword")?.value;

    const passwordConfirm =
        document.getElementById("registerPasswordConfirm")?.value;

    const message =
        document.getElementById("registerMessage");

    if (!name || !phone || !email || !password || !passwordConfirm) {
        if (message) {
            message.textContent =
                "Veuillez remplir tous les champs.";
        }
        return;
    }

    if (password !== passwordConfirm) {
        if (message) {
            message.textContent =
                "❌ Les mots de passe ne correspondent pas.";
        }
        return;
    }

    if (password.length < 6) {
        if (message) {
            message.textContent =
                "❌ Le mot de passe doit contenir au moins 6 caractères.";
        }
        return;
    }

    if (message) {
        message.textContent =
            "Création du compte en cours...";
    }

    try {

        const {
            data,
            error
        } = await supabaseClient.auth.signUp({
            email: email,
            password: password,
            options: {
                data: {
                    full_name: name,
                    phone: phone
                }
            }
        });

        if (error) {
            throw error;
        }

        if (!data?.user) {
            throw new Error(
                "Impossible de créer le compte."
            );
        }

        // Le profil est créé par le trigger handle_new_user_profile
        // à partir des metadata (full_name, phone).

        showModal(`
            <div class="modal-success">

                <h2>Compte créé avec succès 🎉</h2>

                <p>
                    Votre compte Zando a été créé. Un e-mail de confirmation vous a été envoyé : cliquez sur le lien qu'il contient avant de vous connecter.
                </p>

                <p>
                    Vous pouvez maintenant vous connecter
                    et commencer vos achats.
                </p>

                <button
                    class="btn btn-primary"
                    onclick="showLoginForm()"
                >
                    Se connecter
                </button>

            </div>
        `);

    } catch (error) {

        console.error(
            "❌ Erreur création compte Zando :",
            error
        );

        if (message) {
            message.textContent =
                "❌ " + (
                    error.message ||
                    "Impossible de créer le compte."
                );
        }

    }

}


function showLoginForm() {

    showModal(`
        <h2>Connexion à Zando 👋</h2>

        <p>
            Connectez-vous à votre compte Zando.
        </p>

        <form id="loginForm">

            <label>
                Adresse e-mail
            </label>

            <input
                type="email"
                id="loginEmail"
                required
                autocomplete="email"
                placeholder="vous@exemple.com"
                style="
                    width:100%;
                    padding:12px;
                    margin:8px 0 15px;
                    border:1px solid #d1d5db;
                    border-radius:8px;
                "
            >

            <label>
                Mot de passe
            </label>

            <input
                type="password"
                id="loginPassword"
                required
                autocomplete="current-password"
                placeholder="Votre mot de passe"
                style="
                    width:100%;
                    padding:12px;
                    margin:8px 0 15px;
                    border:1px solid #d1d5db;
                    border-radius:8px;
                "
            >

            <button
                type="submit"
                class="btn btn-primary"
                style="width:100%"
            >
                Se connecter
            </button>

            <div style="text-align:right;margin:-5px 0 15px;">
                <button
                    type="button"
                    id="forgotPasswordBtn"
                    style="border:0;background:none;color:#2563eb;font-weight:700;cursor:pointer;padding:4px 0;"
                >
                    Mot de passe oublié ?
                </button>
            </div>

            <div style="text-align:center;margin:16px 0;color:#64748b;">
                — ou —
            </div>

            <button
                type="button"
                id="googleLoginBtn"
                style="width:100%;padding:12px;border:1px solid #d1d5db;border-radius:8px;background:white;color:#1f2937;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;"
            >
                <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15z"/>
                    <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44z"/>
                    <path fill="#FBBC05" d="M12.6 27.7a12 12 0 0 1 0-7.4V15H5.8a20 20 0 0 0 0 18z"/>
                    <path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.8-5.8C34.1 5.8 29.5 4 24 4A20 20 0 0 0 5.8 15l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z"/>
                </svg>
                Continuer avec Google
            </button>

            <button
                type="button"
                id="phoneLoginBtn"
                style="width:100%;padding:12px;margin-top:12px;border:1px solid #d1d5db;border-radius:8px;background:#f8fafc;color:#1f2937;font-weight:700;cursor:pointer;"
            >
                📱 Continuer avec un numéro de téléphone
            </button>

        </form>

        <div
            style="
                margin-top:18px;
                text-align:center;
                padding-top:15px;
                border-top:1px solid #e5e7eb;
            "
        >
            <p style="margin:0 0 8px;color:#64748b;">
                Vous n'avez pas encore de compte ?
            </p>

            <button
                type="button"
                onclick="showRegisterForm()"
                style="
                    border:0;
                    background:none;
                    color:#2563eb;
                    font-weight:800;
                    cursor:pointer;
                    font-size:14px;
                "
            >
                Créer un compte
            </button>
        </div>

        <p
            id="loginMessage"
            style="margin-top:15px;"
        ></p>
    `);

    const form =
        document.getElementById("loginForm");

    form?.addEventListener(
        "submit",
        loginZando
    );

    // ZANDO PASSWORD RECOVERY HANDLER
    const forgotPasswordButton = document.getElementById("forgotPasswordBtn");

    forgotPasswordButton?.addEventListener("click", async () => {
        const emailInput = document.getElementById("loginEmail");
        const message = document.getElementById("loginMessage");
        const email = emailInput?.value.trim();

        if (!email || !emailInput?.checkValidity()) {
            if (message) {
                message.textContent = "Veuillez saisir une adresse e-mail valide.";
            }
            emailInput?.focus();
            return;
        }

        forgotPasswordButton.disabled = true;

        if (message) {
            message.textContent = "Envoi de l'e-mail de récupération...";
        }

        try {
            const { error } =
                await supabaseClient.auth.resetPasswordForEmail(email, {
                    redirectTo: "https://angekalenga-ai.github.io/zando/reset-password.html"
                });

            if (error) throw error;

            if (message) {
                message.textContent =
                    "Si cette adresse correspond à un compte, un e-mail de récupération a été envoyé. Vérifiez également vos courriers indésirables.";
            }
        } catch (error) {
            console.error("Erreur récupération du mot de passe :", error);

            if (message) {
                message.textContent =
                    "Impossible d'envoyer l'e-mail : " +
                    (error.message || "Veuillez réessayer plus tard.");
            }
        } finally {
            forgotPasswordButton.disabled = false;
        }
    });

    const googleButton = document.getElementById("googleLoginBtn");

    googleButton?.addEventListener("click", async () => {
        const message = document.getElementById("loginMessage");

        googleButton.disabled = true;
        if (message) {
            message.textContent = "Redirection vers Google...";
        }

        try {
            const { error } = await supabaseClient.auth.signInWithOAuth({
                provider: "google",
                options: {
                    redirectTo: "https://angekalenga-ai.github.io/zando/index.html"
                }
            });

            if (error) throw error;

        } catch (error) {
            console.error("Erreur connexion Google :", error);

            if (message) {
                message.textContent =
                    "Connexion Google impossible : " + (error.message || error);
            }

            googleButton.disabled = false;
        }
    });

    const phoneButton = document.getElementById("phoneLoginBtn");

    phoneButton?.addEventListener("click", showPhoneLoginPreview);

}


/* =====================================================
   PHONE LOGIN PREVIEW
===================================================== */

function showPhoneLoginPreview() {
    showModal(`
        <h2>Connexion par téléphone 📱</h2>
        <p>Entrez votre numéro au format international.</p>

        <form id="phonePreviewForm">
            <label for="phonePreviewNumber">Numéro de téléphone</label>
            <input
                type="tel"
                id="phonePreviewNumber"
                required
                autocomplete="tel"
                placeholder="+243 8XX XXX XXX"
                style="width:100%;padding:12px;margin:8px 0 15px;border:1px solid #d1d5db;border-radius:8px;"
            >

            <button
                type="submit"
                class="btn btn-primary"
                style="width:100%;"
            >
                Continuer
            </button>
        </form>

        <p id="phonePreviewMessage" style="margin-top:12px;color:#64748b;"></p>

        <button
            type="button"
            id="phonePreviewBack"
            style="margin-top:10px;border:0;background:none;color:#2563eb;font-weight:700;cursor:pointer;"
        >
            ← Retour à la connexion
        </button>
    `);

    document.getElementById("phonePreviewForm")?.addEventListener("submit", (event) => {
        event.preventDefault();

        const phone = document.getElementById("phonePreviewNumber")?.value.trim();
        const message = document.getElementById("phonePreviewMessage");

        if (!phone || !/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s().-]/g, ""))) {
            if (message) {
                message.textContent = "Veuillez saisir un numéro international valide, par exemple +243812345678.";
            }
            return;
        }

        showPhoneOtpPreview(phone.replace(/[\s().-]/g, ""));
    });

    document.getElementById("phonePreviewBack")?.addEventListener("click", showLoginForm);
}


function showPhoneOtpPreview(phone) {
    showModal(`
        <h2>Vérification du numéro 🔐</h2>
        <p>Numéro saisi : <strong>${escapeHTML(phone)}</strong></p>

        <p style="padding:12px;background:#fff7ed;border-radius:8px;color:#9a3412;">
            L'envoi des SMS n'est pas encore activé sur Zando. Aucun code n'a été envoyé.
        </p>

        <label for="phonePreviewOtp">Code de vérification à 6 chiffres</label>
        <input
            type="text"
            id="phonePreviewOtp"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            placeholder="••••••"
            disabled
            style="width:100%;padding:12px;margin:8px 0 15px;border:1px solid #d1d5db;border-radius:8px;text-align:center;letter-spacing:8px;"
        >

        <button
            type="button"
            disabled
            style="width:100%;padding:12px;border:0;border-radius:8px;background:#e5e7eb;color:#64748b;font-weight:700;cursor:not-allowed;"
        >
            Vérification bientôt disponible
        </button>

        <button
            type="button"
            id="phoneOtpBack"
            style="margin-top:12px;border:0;background:none;color:#2563eb;font-weight:700;cursor:pointer;"
        >
            ← Modifier le numéro
        </button>
    `);

    document.getElementById("phoneOtpBack")?.addEventListener("click", showPhoneLoginPreview);
}


/* =====================================================
   LOGIN
===================================================== */

async function loginZando(event) {

    event.preventDefault();

    const email =
        document.getElementById("loginEmail")?.value.trim();

    const password =
        document.getElementById("loginPassword")?.value;

    const message =
        document.getElementById("loginMessage");

    if (!email || !password) {
        if (message) {
            message.textContent =
                "Veuillez remplir tous les champs.";
        }
        return;
    }

    if (message) {
        message.textContent =
            "Connexion en cours...";
    }

    console.log("🔐 Tentative de connexion :", email);

    try {

        const loginPromise =
            supabaseClient.auth.signInWithPassword({
                email: email,
                password: password
            });

        const timeoutPromise =
            new Promise((_, reject) => {
                setTimeout(() => {
                    reject(
                        new Error(
                            "La connexion Supabase prend trop de temps. Vérifiez votre connexion Internet."
                        )
                    );
                }, 15000);
            });

        const {
            data,
            error
        } = await Promise.race([
            loginPromise,
            timeoutPromise
        ]);

        if (error) {

            console.error(
                "❌ Erreur Supabase Auth :",
                error
            );

            if (message) {
                message.textContent =
                    "❌ " + (
                        error.message ||
                        "Échec de la connexion."
                    );
            }

            return;
        }

        console.log(
            "✅ Connexion réussie :",
            data.user?.id
        );

        /*
         * Redirection automatique de l'administrateur
         * vers ZandoAdmin après connexion.
         */
        const {
            data: adminProfile,
            error: adminProfileError
        } = await supabaseClient
            .from("profiles")
            .select("role")
            .eq("id", data.user.id)
            .maybeSingle();

        if (!adminProfileError && adminProfile?.role === "admin") {
            window.location.href = "admin/index.html";
            return;
        }

        closeModal();

        showModal(`
            <div class="modal-success">

                <h2>Bienvenue sur Zando 🎉</h2>

                <p>
                    Vous êtes maintenant connecté.
                </p>

                <button
                    class="btn btn-primary"
                    onclick="closeModal()"
                >
                    Continuer
                </button>

            </div>
        `);

    } catch (error) {

        console.error(
            "❌ Exception connexion :",
            error
        );

        if (message) {

            message.textContent =
                "❌ " + (
                    error.message ||
                    "Impossible de contacter Supabase."
                );

        }

    }

}


/* =====================================================
   LOGOUT
===================================================== */

async function logoutZando() {

    const {
        error
    } = await supabaseClient.auth.signOut();

    if (error) {

        console.error(
            "❌ Déconnexion :",
            error
        );

        return;
    }

    closeModal();

    showModal(`
        <h2>À bientôt 👋</h2>

        <p>
            Vous êtes maintenant déconnecté.
        </p>

        <button
            class="btn btn-primary"
            onclick="closeModal()"
        >
            Fermer
        </button>
    `);

}


/* =====================================================
   SELLER — CANDIDATURE EN 5 ÉTAPES
===================================================== */

function setupSeller() {
    sellerButton?.addEventListener("click", async () => {
        const user = await getCurrentUser();

        if (!user) {
            showModal(`
                <h2>Devenir vendeur 🏪</h2>
                <p>Connectez-vous à votre compte Zando pour déposer une candidature vendeur.</p>
                <button class="btn btn-primary" style="width:100%;"
                    onclick="showLoginForm()">
                    Se connecter
                </button>
            `);
            return;
        }

        try {
            const { data: profile, error: profileError } =
                await supabaseClient
                    .from("profiles")
                    .select("role")
                    .eq("id", user.id)
                    .single();

            if (profileError) throw profileError;

            if (profile.role === "admin") {
                showModal(`
                    <h2>Compte administrateur</h2>
                    <p>Un compte administrateur ne peut pas déposer une candidature vendeur.</p>
                    <button class="btn btn-primary" onclick="closeModal()">Compris</button>
                `);
                return;
            }

            const { data: existingStore, error: storeError } =
                await supabaseClient
                    .from("stores")
                    .select("id,name,status")
                    .eq("owner_id", user.id)
                    .maybeSingle();

            if (storeError) throw storeError;

            if (existingStore && profile.role === "seller") {
                window.location.href = "seller.html";
                return;
            }

            if (existingStore) {
                showModal(`
                    <h2>Boutique déjà enregistrée</h2>
                    <p>Une boutique est déjà associée à votre compte. Contactez l'équipe Zando pour vérifier son statut.</p>
                    <button class="btn btn-primary" onclick="closeModal()">Fermer</button>
                `);
                return;
            }

            const { data: application, error: applicationError } =
                await supabaseClient
                    .from("seller_applications")
                    .select("id,review_status,review_note")
                    .eq("user_id", user.id)
                    .maybeSingle();

            if (applicationError) throw applicationError;

            if (application) {
                const status = {
                    pending: "en attente d'examen",
                    approved: "approuvée",
                    rejected: "rejetée"
                }[application.review_status] || "déjà enregistrée";

                showModal(`
                    <h2>Candidature déjà enregistrée</h2>
                    <p>Votre candidature est actuellement : <strong>${escapeHTML(status)}</strong>.</p>
                    ${application.review_note ? `<p>${escapeHTML(application.review_note)}</p>` : ""}
                    <button class="btn btn-primary" onclick="closeModal()">Fermer</button>
                `);
                return;
            }

            if (profile.role !== "customer") {
                showModal(`
                    <h2>Compte non éligible</h2>
                    <p>Votre type de compte ne permet pas de déposer une candidature vendeur actuellement.</p>
                    <button class="btn btn-primary" onclick="closeModal()">Fermer</button>
                `);
                return;
            }

            if (typeof window.openSellerWizard !== "function") {
                throw new Error("Le formulaire vendeur n'est pas encore chargé. Actualisez la page.");
            }

            await window.openSellerWizard(supabaseClient, user);

        } catch (error) {
            console.error("Vérification candidature vendeur :", error);

            showModal(`
                <h2>Vérification impossible</h2>
                <p>${escapeHTML(error.message || "Erreur inconnue.")}</p>
                <button class="btn btn-primary" onclick="closeModal()">Fermer</button>
            `);
        }
    });
}


/* =====================================================
   MODAL
===================================================== */

function setupModal() {

    modalClose?.addEventListener(
        "click",
        closeModal
    );


    modalOverlay?.addEventListener(
        "click",
        (event) => {

            if (
                event.target === modalOverlay
            ) {

                closeModal();

            }

        }
    );


    document.addEventListener(
        "keydown",
        (event) => {

            if (
                event.key === "Escape" &&
                modalOverlay.classList.contains("active")
            ) {

                closeModal();

            }

        }
    );

}


function showModal(content) {

    if (!modalOverlay || !modalContent) {
        return;
    }

    modalContent.innerHTML = content;

    modalOverlay.classList.add("active");

    document.body.style.overflow = "hidden";

}


function closeModal() {

    modalOverlay?.classList.remove("active");

    document.body.style.overflow = "";

}


/* =====================================================
   SECURITY HELPER
===================================================== */

function escapeHTML(value) {

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

}


/* =====================================================
   GLOBAL FUNCTIONS
===================================================== */

window.closeModal = closeModal;

window.removeFromCart = removeFromCart;

window.checkout = checkout;

window.logoutZando = logoutZando;
