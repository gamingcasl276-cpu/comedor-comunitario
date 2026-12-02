"use strict";

// ==========================================
// 1. CONFIGURACIÓN Y DATOS
// ==========================================

const STORAGE_KEY = "comedor-comunitario-v1";
const DEFAULT_PLANNED = 180;

const state = {
    planned: DEFAULT_PLANNED,
    records: []
};

let nextId = 1;

// ==========================================
// 2. ELEMENTOS HTML
// ==========================================

const $ = (id) => document.getElementById(id);

const screens = {
    home: $("screen-home"),
    records: $("screen-records"),
    form: $("screen-form"),
    confirm: $("screen-confirm")
};

const navButtons = document.querySelectorAll(".nav-button");

const rationForm = $("ration-form");
const recordsList = $("records-list");
const allRecordsList = $("all-records-list");

const searchInput = $("search-input");
const searchInputAll = $("search-input-all");

const formError = $("form-error");

const thirdPartyCheck = $("third-party-check");
const thirdPartyField = $("third-party-field");
const thirdPartyNameInput = $("third-party-name");

const plannedInput = $("planned-input");
const plannedMessage = $("planned-message");

const confirmSummary = $("confirm-summary");

// ==========================================
// 3. GUARDAR Y RECUPERAR DATOS
// ==========================================

function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
        console.error("Error al guardar:", error);
    }
}

function loadData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (!saved) return;

        const parsed = JSON.parse(saved);

        if (Number.isInteger(parsed.planned) && parsed.planned >= 1) {
            state.planned = parsed.planned;
        }

        if (Array.isArray(parsed.records)) {
            state.records = parsed.records.filter((record) =>
                record &&
                Number.isInteger(record.id) &&
                typeof record.householdCode === "string" &&
                Number.isInteger(record.qty) &&
                record.qty >= 1 &&
                ["Confirmado", "Entregado"].includes(record.status)
            );

            // Compatibilidad con registros anteriores
            state.records.forEach((record) => {
                record.householdName = record.householdName || "";
                record.thirdParty = Boolean(record.thirdParty);
                record.thirdPartyName = record.thirdPartyName || "";
            });

            nextId = state.records.reduce(
                (max, record) => Math.max(max, record.id),
                0
            ) + 1;
        }
    } catch (error) {
        console.error("Error al recuperar datos:", error);
    }
}

// ==========================================
// 4. NAVEGACIÓN
// ==========================================

function showScreen(name) {
    if (!screens[name]) return;

    Object.entries(screens).forEach(([screenName, element]) => {
        if (element) {
            element.classList.toggle("active", screenName === name);
        }
    });

    navButtons.forEach((button) => {
        button.classList.toggle(
            "active",
            button.dataset.screen === name
        );
    });

    const titles = {
        home: "Panel principal",
        records: "Control de raciones",
        form: "Nueva asignación",
        confirm: "Registro confirmado"
    };

    if ($("page-title")) {
        $("page-title").textContent = titles[name] || "Comedor Comunitario";
    }

    if (name === "home" || name === "records") {
        renderDashboard();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================
// 5. CÁLCULOS
// ==========================================

function getTotals() {
    const assigned = state.records.reduce(
        (total, record) => total + record.qty,
        0
    );

    const delivered = state.records
        .filter((record) => record.status === "Entregado")
        .reduce((total, record) => total + record.qty, 0);

    return {
        assigned,
        delivered,
        remaining: state.planned - assigned
    };
}

// ==========================================
// 6. ESTADÍSTICAS
// ==========================================

function renderMetrics() {
    const { assigned, delivered, remaining } = getTotals();

    if ($("metric-planned")) $("metric-planned").textContent = state.planned;
    if ($("metric-assigned")) $("metric-assigned").textContent = assigned;
    if ($("metric-delivered")) $("metric-delivered").textContent = delivered;
    if ($("metric-remaining")) $("metric-remaining").textContent = remaining;

    if (plannedInput) plannedInput.value = state.planned;

    const percent = state.planned > 0
        ? Math.min((assigned / state.planned) * 100, 100)
        : 0;

    if ($("progress-percent")) {
        $("progress-percent").textContent = `${percent.toFixed(1)}%`;
    }

    if ($("progress-bar")) {
        $("progress-bar").style.width = `${percent}%`;
    }
}

// ==========================================
// 7. MOSTRAR REGISTROS
// ==========================================

function createRecordElement(record) {
    const item = document.createElement("article");
    item.className = "record-item";

    const info = document.createElement("div");
    info.className = "record-info";

    const code = document.createElement("div");
    code.className = "record-code";

    code.textContent = record.householdName
        ? `${record.householdCode} · ${record.householdName}`
        : record.householdCode;

    const meta = document.createElement("div");
    meta.className = "record-meta";

    meta.textContent =
        `${record.qty} ración(es) · ` +
        (record.thirdParty
            ? `Retira: ${record.thirdPartyName}`
            : "Retiro directo");

    info.append(code, meta);

    const actions = document.createElement("div");
    actions.className = "record-actions";

    const badge = document.createElement("span");
    badge.className = "badge " +
        (record.status === "Entregado"
            ? "badge-delivered"
            : "badge-confirmed");

    badge.textContent = record.status;

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "btn btn-light btn-small";
    editButton.textContent = "Editar";

    editButton.addEventListener("click", () => {
        editRecord(record.id);
    });

    const statusButton = document.createElement("button");
    statusButton.type = "button";
    statusButton.className = "btn btn-light btn-small";

    statusButton.textContent = record.status === "Entregado"
        ? "Deshacer entrega"
        : "Marcar entregado";

    statusButton.addEventListener("click", () => {
        toggleStatus(record.id);
    });

    actions.append(badge, editButton, statusButton);
    item.append(info, actions);

    return item;
}

function renderRecords(container, query = "") {
    if (!container) return;

    container.replaceChildren();

    const normalizedQuery = query.trim().toLowerCase();

    const filtered = state.records.filter((record) => {
        const searchable = [
            record.householdCode,
            record.householdName,
            record.status,
            record.thirdPartyName
        ].join(" ").toLowerCase();

        return searchable.includes(normalizedQuery);
    });

    if (filtered.length === 0) {
        const empty = document.createElement("div");
        empty.className = "empty-state";

        empty.textContent = normalizedQuery
            ? "No hay registros que coincidan con la búsqueda."
            : "Todavía no hay asignaciones.";

        container.appendChild(empty);
        return;
    }

    filtered.forEach((record) => {
        container.appendChild(createRecordElement(record));
    });
}

function renderDashboard() {
    renderMetrics();

    renderRecords(recordsList, searchInput?.value || "");
    renderRecords(allRecordsList, searchInputAll?.value || "");
}

// ==========================================
// 8. CAMBIAR ESTADO
// ==========================================

function toggleStatus(id) {
    const record = state.records.find((item) => item.id === id);

    if (!record) return;

    record.status = record.status === "Entregado"
        ? "Confirmado"
        : "Entregado";

    saveData();
    renderDashboard();
}

// ==========================================
// 9. EDITAR UN REGISTRO
// ==========================================

function editRecord(id) {
    const record = state.records.find((item) => item.id === id);

    if (!record) return;

    // Pedir los datos actuales para modificarlos
    const newCode = prompt(
        "Código del hogar:",
        record.householdCode
    );

    if (newCode === null) return;

    const householdCode = newCode.trim();

    if (!householdCode) {
        alert("El código del hogar no puede estar vacío.");
        return;
    }

    const newName = prompt(
        "Referencia o apellido ficticio:",
        record.householdName || ""
    );

    if (newName === null) return;

    const householdName = newName.trim();

    const newQty = prompt(
        "Cantidad de raciones:",
        record.qty
    );

    if (newQty === null) return;

    const qty = Number(newQty);

    if (!Number.isInteger(qty) || qty < 1) {
        alert("La cantidad debe ser un número entero mayor que cero.");
        return;
    }

    const newStatus = prompt(
        "Estado: escribe Confirmado o Entregado",
        record.status
    );

    if (newStatus === null) return;

    const status = newStatus.trim().toLowerCase() === "entregado"
        ? "Entregado"
        : newStatus.trim().toLowerCase() === "confirmado"
            ? "Confirmado"
            : null;

    if (!status) {
        alert("El estado debe ser Confirmado o Entregado.");
        return;
    }

    const newThirdParty = confirm(
        "¿El retiro lo realiza un tercero?\n\nAceptar = Sí\nCancelar = No"
    );

    let thirdPartyName = "";

    if (newThirdParty) {
        const name = prompt(
            "Identificador ficticio de quien retira:",
            record.thirdPartyName || ""
        );

        if (name === null) return;

        thirdPartyName = name.trim();

        if (!thirdPartyName) {
            alert("Debes indicar quién retira por el hogar.");
            return;
        }
    }

    // Evitar duplicados, excluyendo el registro que estamos editando
    const duplicate = state.records.some((other) =>
        other.id !== record.id &&
        other.householdCode.toLowerCase() === householdCode.toLowerCase()
    );

    if (duplicate) {
        alert("Ya existe otro registro con ese código de hogar.");
        return;
    }

    // Comprobar que no se exceda la previsión diaria
    const assignedWithoutRecord = state.records
        .filter((other) => other.id !== record.id)
        .reduce((total, other) => total + other.qty, 0);

    if (assignedWithoutRecord + qty > state.planned) {
        alert(
            `No hay suficientes raciones.\n` +
            `Disponibles para este registro: ${state.planned - assignedWithoutRecord}.`
        );
        return;
    }

    // Guardar los cambios
    record.householdCode = householdCode;
    record.householdName = householdName;
    record.qty = qty;
    record.status = status;
    record.thirdParty = newThirdParty;
    record.thirdPartyName = thirdPartyName;

    saveData();
    renderDashboard();

    alert("Registro actualizado correctamente.");
}

// ==========================================
// 10. FORMULARIO
// ==========================================

function resetForm() {
    if (rationForm) rationForm.reset();

    if ($("ration-qty")) $("ration-qty").value = 1;

    if (thirdPartyField) thirdPartyField.hidden = true;

    if (thirdPartyNameInput) {
        thirdPartyNameInput.required = false;
    }

    clearError();
}

function openForm() {
    resetForm();
    showScreen("form");
}

function closeForm() {
    resetForm();
    showScreen("home");
}

function showError(message) {
    if (!formError) return;

    formError.textContent = message;
    formError.hidden = false;
}

function clearError() {
    if (!formError) return;

    formError.textContent = "";
    formError.hidden = true;
}

// ==========================================
// 11. PREVISIÓN DIARIA
// ==========================================

function updatePlanned() {
    if (!plannedInput || !plannedMessage) return;

    plannedMessage.textContent = "";
    plannedMessage.className = "message";

    const newPlanned = Number(plannedInput.value);

    if (!Number.isInteger(newPlanned) || newPlanned < 1) {
        plannedMessage.textContent =
            "Ingresa un número entero mayor que cero.";

        plannedMessage.classList.add("error");
        return;
    }

    const { assigned } = getTotals();

    if (newPlanned < assigned) {
        plannedMessage.textContent =
            `No puedes establecer menos de ${assigned} raciones, porque ya están asignadas.`;

        plannedMessage.classList.add("error");
        return;
    }

    state.planned = newPlanned;

    saveData();
    renderDashboard();

    plannedMessage.textContent = "Previsión actualizada correctamente.";
    plannedMessage.classList.add("success");
}

// ==========================================
// 12. REGISTRAR UNA ASIGNACIÓN
// ==========================================

function saveRecord(event) {
    event.preventDefault();
    clearError();

    const householdCode = $("household-code")?.value.trim() || "";
    const householdName = $("household-name")?.value.trim() || "";
    const qty = Number($("ration-qty")?.value);

    // Compatible con select o radio buttons
    const statusSelect = $("ration-status");
    const statusRadio = document.querySelector('input[name="status"]:checked');

    const status = statusSelect
        ? statusSelect.value
        : statusRadio?.value || "";

    const thirdParty = thirdPartyCheck?.checked || false;
    const thirdPartyName = thirdPartyNameInput?.value.trim() || "";

    if (!householdCode) {
        showError("Ingresa el código del hogar.");
        return;
    }

    if (!Number.isInteger(qty) || qty < 1) {
        showError("La cantidad debe ser un número entero mayor que cero.");
        return;
    }

    if (!["Confirmado", "Entregado"].includes(status)) {
        showError("Selecciona un estado válido.");
        return;
    }

    if (thirdParty && !thirdPartyName) {
        showError("Ingresa el identificador de quien retira.");
        return;
    }

    // Evitar registrar el mismo hogar dos veces
    const duplicate = state.records.some((record) =>
        record.householdCode.toLowerCase() === householdCode.toLowerCase()
    );

    if (duplicate) {
        showError(
            "Ese hogar ya está registrado. Busca su registro y utiliza el botón Editar."
        );
        return;
    }

    const { assigned } = getTotals();

    if (assigned + qty > state.planned) {
        showError(
            `No hay suficientes raciones disponibles. Cupo restante: ${state.planned - assigned}.`
        );
        return;
    }

    const newRecord = {
        id: nextId++,
        householdCode,
        householdName,
        qty,
        status,
        thirdParty,
        thirdPartyName
    };

    state.records.unshift(newRecord);

    saveData();
    renderDashboard();

    if (confirmSummary) {
        confirmSummary.replaceChildren();

        const summary = [
            ["Código del hogar", newRecord.householdCode],
            ["Referencia", newRecord.householdName || "No especificada"],
            ["Cantidad", `${newRecord.qty} ración(es)`],
            ["Estado", newRecord.status],
            [
                "Retiro por tercero",
                newRecord.thirdParty ? `Sí · ${newRecord.thirdPartyName}` : "No"
            ],
            ["Cupo restante", `${getTotals().remaining} raciones`]
        ];

        summary.forEach(([label, value]) => {
            const dt = document.createElement("dt");
            dt.textContent = label;

            const dd = document.createElement("dd");
            dd.textContent = value;

            confirmSummary.append(dt, dd);
        });
    }

    resetForm();
    showScreen("confirm");
}

// ==========================================
// 13. CONECTAR BOTONES
// ==========================================

navButtons.forEach((button) => {
    button.addEventListener("click", () => {
        showScreen(button.dataset.screen);
    });
});

$("btn-new")?.addEventListener("click", openForm);
$("btn-new-records")?.addEventListener("click", openForm);
$("btn-close-form")?.addEventListener("click", closeForm);
$("btn-cancel")?.addEventListener("click", closeForm);

$("btn-view-all")?.addEventListener("click", () => {
    showScreen("records");
});

$("btn-update-planned")?.addEventListener("click", updatePlanned);

searchInput?.addEventListener("input", renderDashboard);
searchInputAll?.addEventListener("input", renderDashboard);

thirdPartyCheck?.addEventListener("change", () => {
    if (thirdPartyField) {
        thirdPartyField.hidden = !thirdPartyCheck.checked;
    }

    if (thirdPartyNameInput) {
        thirdPartyNameInput.required = thirdPartyCheck.checked;

        if (!thirdPartyCheck.checked) {
            thirdPartyNameInput.value = "";
        }
    }
});

rationForm?.addEventListener("submit", saveRecord);

$("btn-another")?.addEventListener("click", openForm);

$("btn-confirm-home")?.addEventListener("click", () => {
    showScreen("home");
});

// ==========================================
// 14. INICIAR
// ==========================================

loadData();
renderDashboard();
showScreen("home");