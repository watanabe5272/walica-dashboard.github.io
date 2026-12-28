// 初期状態の小分類
const DEFAULT_MINOR_CATEGORIES = {
    "固定費": [
        "家賃",
        "電気",
        "水道",
        "ガス",
        "駐車場",
        "その他固定費"
    ],

    "変動費": [
        "食費",
        "日用品",
        "娯楽",
        "その他変動費"
    ],

    "特別費": [
        "家具",
        "家電",
        "顔合わせ",
        "防災",
        "その他特別費"
    ]
};

// ユーザーが編集できる大分類
const EDITABLE_CATEGORIES = [
    "固定費",
    "変動費",
    "特別費"
];

// 不明分類は固定
const UNKNOWN_CATEGORIES = {
    "不明": "#92969e",
    "未分類": "#c8cbd0"
};

const CATEGORY_PALETTES = {
    "固定費": [
        "#5279ae",
        "#81a0ca",
        "#3b6295",
        "#b0c5e2",
        "#668bbd",
        "#d1dff0",
        "#294c7a",
        "#98b3d6",
        "#c1d2e8",
        "#e4edf7"
    ],

    "変動費": [
        "#4d9674",
        "#a1cdb5",
        "#39785b",
        "#78b394",
        "#c7e3d3",
        "#285c43",
        "#5da583",
        "#8cbea3",
        "#b5d8c4",
        "#dceee4"
    ],

    "特別費": [
        "#d49a48",
        "#f0d4a8",
        "#bf8234",
        "#e5b56e",
        "#f7e7cf",
        "#986122",
        "#dba55a",
        "#ecc58a",
        "#f3ddba",
        "#faf1e3"
    ]
};

const CATEGORY_HUES = {
    "固定費": 215,
    "変動費": 150,
    "特別費": 35
};

const MAJOR_COLORS = {
    "固定費": "#5279ae",
    "変動費": "#4d9674",
    "特別費": "#d49a48",
    "不明": "#92969e"
};

const STORAGE_KEY = "walica_categories_v1";

const colorContext = document
    .createElement("canvas")
    .getContext("2d");

function normalizeColor(color) {

    colorContext.fillStyle = "#000000";
    colorContext.fillStyle = color;

    return colorContext.fillStyle;
}
function generateCategoryColor(major, categories) {

    const palette = CATEGORY_PALETTES[major];

    const usedColors = new Set(
        Object.values(categories).map(normalizeColor)
    );

    // カラーパレットから未使用色を取得
    const availableColor = palette.find(
        color => !usedColors.has(normalizeColor(color))
    );

    if (availableColor) {
        return availableColor;
    }

    // パレットを使い切った場合はHSLで生成
    const hue = CATEGORY_HUES[major];

    const saturations = [45, 60, 30, 75, 90];

    const lightnesses = [
        45, 65, 35, 75, 55,
        25, 85, 40, 60, 50, 70, 30, 80
    ];

    const hueOffsets = [0, -8, 8, -15, 15];

    for (const offset of hueOffsets) {

        for (const saturation of saturations) {

            for (const lightness of lightnesses) {

                const color =
                    `hsl(${hue + offset}, ` +
                    `${saturation}%, ${lightness}%)`;

                if (!usedColors.has(normalizeColor(color))) {
                    return color;
                }
            }
        }
    }

    throw new Error("使用可能な色がありません。");
}

function createDefaultCategories() {

    const categories = {};

    EDITABLE_CATEGORIES.forEach(major => {

        categories[major] = {};

        DEFAULT_MINOR_CATEGORIES[major].forEach(minor => {

            categories[major][minor] =
                generateCategoryColor(
                    major,
                    categories[major]
                );
        });
    });

    categories["不明"] = {
        ...UNKNOWN_CATEGORIES
    };

    return categories;
}

function loadCategories() {

    try {

        const saved = localStorage.getItem(STORAGE_KEY);

        if (!saved) {
            return createDefaultCategories();
        }

        const parsed = JSON.parse(saved);

        const categories = {};

        EDITABLE_CATEGORIES.forEach(major => {

            const minors = parsed?.[major];

            if (
                !minors ||
                typeof minors !== "object" ||
                Array.isArray(minors)
            ) {
                throw new Error("分類設定の形式が不正です。");
            }

            categories[major] = {};

            Object.entries(minors).forEach(([minor, color]) => {

                if (
                    !isValidCategoryName(minor) ||
                    typeof color !== "string" ||
                    !CSS.supports("color", color)
                ) {
                    throw new Error("小分類の設定が不正です。");
                }

                categories[major][minor] = color;
            });
        });

        // 不明分類は常に固定
        categories["不明"] = {
            ...UNKNOWN_CATEGORIES
        };

        return categories;

    } catch (error) {

        console.warn("分類設定の読み込みに失敗しました。", error);

        return createDefaultCategories();
    }
}

function saveCategories(categories) {

    localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(categories)
    );
}

function isValidCategoryName(name) {

    return (
        typeof name === "string" &&
        name.trim().length > 0 &&
        name.length <= 40 &&
        !Object.hasOwn(Object.prototype, name) &&
        name !== "prototype"
    );
}

let CATEGORIES = loadCategories();

// 読み込んだCSVの元データ
let rawRows = null;

// 設定画面で編集中の分類
let editingCategories = null;

// 設定画面で選択中の大分類
let editingMajor = "固定費";

const selectedCategories = new Set(
    Object.keys(CATEGORIES)
);

function formatYen(amount) {
    return `¥${amount.toLocaleString("ja-JP")}`;
};

async function loadCSV(file) {

    const text = await file.text();

    const result = Papa.parse(text, {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: header => header.trim()
    });

    if (result.errors.length > 0) {
        throw new Error("CSVの形式に問題があります。");
    }

    return result.data;
}

function preprocess(rows) {

    return rows.map(row => {

        // 年月を抽出
        const [year, month] = row["登録日"].trim().split("/");

        const yearMonth =
            `${year}-${month.padStart(2, "0")}`;

        // 金額を数値に変換
        const amount = Number(
            row["金額"].replaceAll(",", "")
        );

        if (!Number.isFinite(amount) || amount < 0) {
            throw new Error("金額が不正です。");
        }

        // 日本円以外の通貨は未対応
        if (row["通貨"].trim() !== "JPY") {
            throw new Error("JPY以外の通貨が含まれています。");
        }

        let major = row["大分類"]?.trim();
        let minor = row["小分類"]?.trim();

        // 未登録の分類は不明として扱う
        if (
            !Object.hasOwn(CATEGORIES, major) ||
            !Object.hasOwn(CATEGORIES[major], minor)
        ) {
            major = "不明";
            minor = "未分類";
        }

        return {
            month: yearMonth,
            date: row["登録日"].trim(),
            name: row["品目名"],
            payer: row["払った人"],
            borrowers: row["借りている人"],
            amount: amount,
            major: major,
            minor: minor
        };
    });
}

function aggregateMonthly(data) {

    const monthly = {};

    data.forEach(row => {

        const { month, amount, major, minor } = row;

        // 年月の初期化
        if (!monthly[month]) {
            monthly[month] = {
                total: 0,
                categories: {}
            };
        }

        // 大分類の初期化
        if (!monthly[month].categories[major]) {
            monthly[month].categories[major] = {};
        }

        const category = monthly[month].categories[major];

        // 小分類ごとの金額を加算
        category[minor] = (category[minor] || 0) + amount;

        // 月間合計を加算
        monthly[month].total += amount;
    });

    return monthly;
}

function setupCategoryFilter(monthly) {

    const container =
        document.getElementById("category-filter");

    // 既存のボタンを削除
    container.replaceChildren();

    Object.keys(CATEGORIES).forEach(major => {

        const button = document.createElement("button");

        button.className = "filter-button";
        button.textContent = major;

        // 現在の選択状態を維持
        button.classList.toggle(
            "inactive",
            !selectedCategories.has(major)
        );

        button.setAttribute(
            "aria-pressed",
            selectedCategories.has(major)
        );

        button.style.setProperty(
            "--category-color",
            MAJOR_COLORS[major]
        );

        button.onclick = () => {

            if (selectedCategories.has(major)) {

                selectedCategories.delete(major);

            } else {

                selectedCategories.add(major);
            }

            button.classList.toggle(
                "inactive",
                !selectedCategories.has(major)
            );

            button.setAttribute(
                "aria-pressed",
                selectedCategories.has(major)
            );

            renderChart(monthly);
        };

        container.appendChild(button);
    });
}

// 選択されている大分類の合計金額を計算
function getFilteredTotal(data) {

    return Object.entries(data.categories)
        .filter(([major]) => selectedCategories.has(major))
        .flatMap(([, minors]) => Object.values(minors))
        .reduce((sum, amount) => sum + amount, 0);
}

function renderChart(monthly) {

    const chart = document.getElementById("chart");

    chart.replaceChildren();

    // 年月順に並び替え
    const months = Object.keys(monthly).sort();

    if (months.length === 0) {
        chart.textContent = "表示するデータがありません。";
        return;
    }

    // 表示対象の月間支出の最大値
    const maxTotal = Math.max(
        0,
        ...months.map(month => getFilteredTotal(monthly[month]))
    );

    // 横軸の最大値を1万円単位で切り上げ
    const maxValue = Math.max(
        10000,
        Math.ceil(maxTotal / 10000) * 10000
    );
    months.forEach(month => {

        const data = monthly[month];

        // 月ごとの行
        const row = document.createElement("div");
        row.className = "chart-row";
        row.style.cursor = "pointer";
        row.addEventListener("click", () => {

            const select = document.getElementById("month-select");

            select.value = month;

            select.dispatchEvent(new Event("change"));
        });

        // 年月ラベル
        const label = document.createElement("span");
        label.className = "month";
        label.textContent = month.replace("-", "/");

        // 積み上げ棒グラフ
        const bar = document.createElement("div");
        bar.className = "bar";

        // 定義したカテゴリ順に描画
        Object.entries(CATEGORIES).forEach(
            ([major, minors]) => {

                if (!selectedCategories.has(major)) return;

                Object.entries(minors).forEach(
                    ([minor, color]) => {

                        const amount =
                            data.categories[major]?.[minor] || 0;

                        if (amount === 0) return;

                        const segment =
                            document.createElement("div");

                        segment.className = "segment";

                        segment.style.width =
                            `${amount / maxValue * 100}%`;

                        segment.style.backgroundColor = color;

                        // マウスを乗せたときに詳細表示
                        segment.title =
                            `${major} / ${minor}\n` +
                            `¥${amount.toLocaleString()}`;

                        bar.appendChild(segment);
                    }
                );
            }
        );

        // 表示対象の月間合計金額
        const total = document.createElement("span");

        total.className = "amount";
        total.textContent = formatYen(getFilteredTotal(data));

        row.append(label, bar, total);
        chart.appendChild(row);
    });

    renderAxis(chart, maxValue);

    // 表示期間
    document.getElementById("period").textContent =
        `${months[0]} 〜 ${months.at(-1)}`;
}

function renderAxis(chart, maxValue) {

    const row = document.createElement("div");
    row.className = "chart-row";

    const axis = document.createElement("div");
    axis.className = "axis";

    const divisions = 5;

    for (let i = 0; i <= divisions; i++) {

        const value = maxValue / divisions * i;

        const label = document.createElement("span");

        label.textContent =
            value === 0 ? "0" : `${value / 10000}万`;

        axis.appendChild(label);
    }

    row.append(
        document.createElement("span"),
        axis,
        document.createElement("span")
    );

    chart.appendChild(row);
}

function renderLegend(data) {

    const legend = document.getElementById("legend");

    legend.replaceChildren();

    Object.entries(CATEGORIES).forEach(([major, minors]) => {

        const group = document.createElement("div");
        group.className = "legend-group";

        const heading = document.createElement("h3");
        heading.textContent = major;

        group.appendChild(heading);

        Object.entries(minors).forEach(([minor, color]) => {

            // 実際に存在する分類のみ表示
            const exists = data.some(
                row => row.major === major &&
                    row.minor === minor &&
                    row.amount > 0
            );

            if (!exists) return;

            const item = document.createElement("div");
            item.className = "legend-item";

            const swatch = document.createElement("span");
            swatch.className = "legend-color";
            swatch.style.backgroundColor = color;

            const label = document.createElement("span");
            label.textContent = minor;

            item.append(swatch, label);
            group.appendChild(item);
        });

        if (group.children.length > 1) {
            legend.appendChild(group);
        }
    });
}

function setupMonthSelector(data, monthly) {

    const select = document.getElementById("month-select");

    const months = Object.keys(monthly).sort().reverse();

    select.replaceChildren();

    months.forEach(month => {

        const option = document.createElement("option");

        option.value = month;
        option.textContent = month.replace("-", "/");

        select.appendChild(option);
    });

    // 月が変更されたときに再描画
    select.onchange = () => {

        renderMonthlyDetail(
            select.value,
            data,
            monthly
        );
    };

    // 初期表示
    if (months.length > 0) {

        select.value = months[0];

        renderMonthlyDetail(
            months[0],
            data,
            monthly
        );
    }
}

function renderMonthlyDetail(month, data, monthly) {

    const monthlyData = monthly[month];

    const records = data.filter(
        row => row.month === month
    );

    renderDonutChart(monthlyData);

    renderExpenseList(records);
}

function renderDonutChart(monthlyData) {

    const donut = document.getElementById("donut-chart");
    const legend = document.getElementById("donut-legend");
    const totalElement = document.getElementById("donut-total");

    legend.replaceChildren();

    const total = monthlyData.total;

    totalElement.textContent = formatYen(total);

    if (total === 0) {
        donut.style.background = "#eee";
        return;
    }

    const gradients = [];

    let currentPercent = 0;

    // 大分類ごとに処理
    Object.entries(CATEGORIES).forEach(([major, minors]) => {

        const group = document.createElement("div");
        group.className = "donut-legend-group";

        const heading = document.createElement("h3");
        heading.textContent = major;

        group.appendChild(heading);

        // 小分類ごとに処理
        Object.entries(minors).forEach(([minor, color]) => {

            const amount =
                monthlyData.categories[major]?.[minor] || 0;

            if (amount === 0) return;

            const percent = amount / total * 100;

            const start = currentPercent;
            const end = currentPercent + percent;

            // 円グラフの色と範囲を設定
            gradients.push(
                `${color} ${start}% ${end}%`
            );

            currentPercent = end;

            // 凡例の生成
            const item = document.createElement("div");
            item.className = "donut-legend-item";

            const dot = document.createElement("span");
            dot.className = "color-dot";
            dot.style.backgroundColor = color;

            const label = document.createElement("span");
            label.textContent = minor;

            const value = document.createElement("span");
            value.textContent = formatYen(amount);

            const percentage = document.createElement("span");
            percentage.className = "percentage";
            percentage.textContent = `${percent.toFixed(1)}%`;

            item.append(dot, label, value, percentage);

            group.appendChild(item);
        });

        // 支出がある大分類のみ表示
        if (group.children.length > 1) {
            legend.appendChild(group);
        }
    });

    // ドーナツグラフの描画
    donut.style.background =
        `conic-gradient(${gradients.join(", ")})`;
}

function renderExpenseList(records) {

    const container = document.getElementById("expense-list");

    container.replaceChildren();

    // 大分類ごとに処理
    Object.entries(CATEGORIES).forEach(([major, minors]) => {

        const majorRecords = records.filter(
            row => row.major === major
        );

        if (majorRecords.length === 0) return;

        const majorTotal = majorRecords.reduce(
            (sum, row) => sum + row.amount, 0
        );

        // 大分類の折りたたみ要素
        const group = document.createElement("details");

        group.className = "expense-group";
        group.open = true;

        group.style.setProperty(
            "--category-color",
            MAJOR_COLORS[major]
        );

        const summary = document.createElement("summary");

        const title = document.createElement("span");
        title.textContent = major;

        const total = document.createElement("span");
        total.className = "group-total";
        total.textContent = formatYen(majorTotal);

        summary.append(title, total);

        group.appendChild(summary);

        // 小分類ごとに処理
        Object.entries(minors).forEach(([minor, color]) => {

            const minorRecords = majorRecords.filter(
                row => row.minor === minor
            );

            if (minorRecords.length === 0) return;

            const minorTotal = minorRecords.reduce(
                (sum, row) => sum + row.amount, 0
            );

            const subgroup = document.createElement("div");
            subgroup.className = "expense-subgroup";

            // 小分類の見出し
            const heading = document.createElement("div");
            heading.className = "expense-subgroup-title";

            const dot = document.createElement("span");
            dot.className = "color-dot";
            dot.style.backgroundColor = color;

            const label = document.createElement("span");
            label.textContent = minor;

            const subtotal = document.createElement("span");
            subtotal.className = "subtotal";
            subtotal.textContent = formatYen(minorTotal);

            heading.append(dot, label, subtotal);

            subgroup.appendChild(heading);

            // 日付順に並び替え
            minorRecords.sort(
                (a, b) => new Date(a.date) - new Date(b.date)
            );

            // 個別の支出記録
            minorRecords.forEach(record => {

                const row = document.createElement("div");
                row.className = "expense-row";

                const date = document.createElement("span");
                date.className = "expense-date";
                date.textContent =
                    record.date.split("/").slice(1).join("/");

                const name = document.createElement("span");
                name.textContent = record.name;

                const amount = document.createElement("span");
                amount.className = "expense-amount";
                amount.textContent = formatYen(record.amount);

                row.append(date, name, amount);

                subgroup.appendChild(row);
            });

            group.appendChild(subgroup);
        });

        container.appendChild(group);
    });
}

function renderSettingsTabs() {

    const container =
        document.getElementById("settings-tabs");

    container.replaceChildren();

    EDITABLE_CATEGORIES.forEach(major => {

        const button = document.createElement("button");

        button.textContent = major;

        button.classList.toggle(
            "active",
            major === editingMajor
        );

        button.setAttribute(
            "aria-pressed",
            major === editingMajor
        );

        button.style.setProperty(
            "--category-color",
            MAJOR_COLORS[major]
        );

        button.onclick = () => {

            editingMajor = major;

            document.getElementById(
                "new-category-name"
            ).value = "";

            renderSettingsTabs();

            renderSettingsCategories();
        };

        container.appendChild(button);
    });
}

function renderSettingsCategories() {

    const container =
        document.getElementById("settings-categories");

    container.replaceChildren();

    const minors = editingCategories[editingMajor];

    if (Object.keys(minors).length === 0) {

        const message = document.createElement("p");

        message.className = "settings-description";
        message.textContent = "小分類が登録されていません。";

        container.appendChild(message);

        return;
    }

    Object.entries(minors).forEach(([minor, color]) => {

        const row = document.createElement("div");
        row.className = "settings-item";

        // 色見本
        const swatch = document.createElement("span");

        swatch.className = "settings-color";
        swatch.style.backgroundColor = color;

        // 小分類名
        const name = document.createElement("span");

        name.className = "settings-item-name";
        name.textContent = minor;

        // 削除ボタン
        const button = document.createElement("button");

        button.className = "settings-delete";
        button.textContent = "削除";

        button.onclick = () => {

            delete editingCategories[editingMajor][minor];

            renderSettingsCategories();
        };

        row.append(swatch, name, button);

        container.appendChild(row);
    });
}

function addMinorCategory() {

    const input =
        document.getElementById("new-category-name");

    const name = input.value.trim();

    // 分類名のチェック
    if (!isValidCategoryName(name)) {

        alert("有効な小分類名を入力してください。");

        return;
    }

    const minors = editingCategories[editingMajor];

    // 同一大分類内での重複チェック
    if (Object.hasOwn(minors, name)) {

        alert("すでに存在する小分類です。");

        return;
    }

    try {

        // 未使用色を自動的に割り当てる
        const color = generateCategoryColor(
            editingMajor,
            minors
        );

        // 編集中の設定に追加
        minors[name] = color;

        input.value = "";

        renderSettingsCategories();

        input.focus();

    } catch (error) {

        alert(error.message);
    }
}

function setupSettings() {

    const dialog =
        document.getElementById("settings-dialog");

    const input =
        document.getElementById("new-category-name");

    // 設定ボタン
    document.getElementById("settings-button").onclick = () => {

        // 現在の設定をコピー
        editingCategories = structuredClone(CATEGORIES);

        editingMajor = "固定費";

        input.value = "";

        renderSettingsTabs();

        renderSettingsCategories();

        dialog.showModal();
    };

    // 閉じるボタン
    document.getElementById("settings-close").onclick = () => {

        dialog.close();
    };

    // キャンセルボタン
    document.getElementById("settings-cancel").onclick = () => {

        dialog.close();
    };

    // 小分類追加ボタン
    document.getElementById("settings-add-button").onclick =
        addMinorCategory;

    // Enterキーでも追加可能
    input.addEventListener("keydown", event => {

        if (event.key === "Enter" && !event.isComposing) {

            event.preventDefault();

            addMinorCategory();
        }
    });

    // 初期設定に戻す
    document.getElementById("settings-reset").onclick = () => {

        editingCategories = createDefaultCategories();

        input.value = "";

        renderSettingsCategories();
    };

    // 保存ボタン
    document.getElementById("settings-save").onclick = () => {

        try {

            saveCategories(editingCategories);

        } catch (error) {

            console.error(error);

            alert("分類設定の保存に失敗しました。");

            return;
        }

        // 保存成功後に実際の設定を更新
        CATEGORIES = structuredClone(editingCategories);

        dialog.close();

        // CSV読み込み済みの場合は再集計
        try {

            refreshDashboard();

        } catch (error) {

            console.error(error);

            document.getElementById("error").textContent =
                "設定は保存されましたが、再集計に失敗しました。";
        }
    };
}

function refreshDashboard() {

    // CSVが未読み込みの場合は何もしない
    if (rawRows === null) return;

    const data = preprocess(rawRows);

    const monthly = aggregateMonthly(data);

    const select =
        document.getElementById("month-select");

    // 現在選択中の年月を保持
    const previousMonth = select.value;

    // 大分類フィルター
    setupCategoryFilter(monthly);

    // 棒グラフ
    renderChart(monthly);

    // 凡例
    renderLegend(data);

    // 月選択・ドーナツグラフ・支出明細
    setupMonthSelector(data, monthly);

    // 設定変更前に選択していた年月を復元
    if (Object.hasOwn(monthly, previousMonth)) {

        select.value = previousMonth;

        select.dispatchEvent(new Event("change"));
    }
}

async function main(file) {

    const errorElement =
        document.getElementById("error");

    errorElement.textContent = "";

    try {

        // 分類前のCSVデータを保持
        rawRows = await loadCSV(file);

        // 集計・描画
        refreshDashboard();

    } catch (error) {

        console.error(error);

        rawRows = null;

        document.getElementById("chart").replaceChildren();

        document.getElementById("legend").replaceChildren();

        document.getElementById("period").textContent = "";

        document.getElementById("month-select").replaceChildren();

        document.getElementById("donut-legend").replaceChildren();

        document.getElementById("expense-list").replaceChildren();

        document.getElementById("donut-chart").style.background =
            "#eee";

        document.getElementById("donut-total").textContent =
            formatYen(0);

        errorElement.textContent = error.message;
    }
}

document.getElementById("csv-file")
    .addEventListener("change", async event => {

        const file = event.target.files[0];

        if (!file) return;

        await main(file);
    });

// 設定画面の初期化
setupSettings();