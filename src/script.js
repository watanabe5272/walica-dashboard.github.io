const CATEGORIES = {
    "固定費": {
        "家賃": "#5279ae",
        "電気": "#81a0ca",
        "水道": "#b0c5e2",
        "ガス": "#3b6295",
        "駐車場": "#668bbd",
        "サブスク費": "#98b3d6",
        "その他固定費": "#d1dff0"
    },

    "変動費": {
        "食費": "#4d9674",
        "日用品": "#78b394",
        "娯楽": "#a1cdb5",
        "交通・自動車費": "#39785b",
        "娯楽費": "#c7e3d3",
        "交際費": "#5da583",
        "衣服・美容費": "#8cbea3",
        "医療・健康費": "#b5d8c4",
        "趣味・学習費": "#6baf98",
        "その他変動費": "#dceee4"
    },

    "特別費": {
        "家具": "#d49a48",
        "家電": "#e5b56e",
        "顔合わせ": "#f0d4a8",
        "防災": "#bf8234",
        "冠婚葬祭費": "#dba55a",
        "自動車維持費": "#ecc58a",
        "その他特別費": "#f7e7cf"
    },

    "不明": {
        "不明": "#92969e",
        "未分類": "#c8cbd0"
    }
};

const MAJOR_COLORS = {
    "固定費": "#5279ae",
    "変動費": "#4d9674",
    "特別費": "#d49a48",
    "不明": "#92969e"
};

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
        if (!CATEGORIES[major]?.[minor]) {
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

    const container = document.getElementById("category-filter");

    Object.keys(CATEGORIES).forEach(major => {

        const button = document.createElement("button");
        button.setAttribute("aria-pressed", "true");

        button.className = "filter-button";
        button.textContent = major;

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

async function main(file) {

    const errorElement = document.getElementById("error");

    errorElement.textContent = "";

    try {

        const rows = await loadCSV(file);

        const data = preprocess(rows);

        const monthly = aggregateMonthly(data);

        setupCategoryFilter(monthly);

        renderChart(monthly);

        renderLegend(data);

        setupMonthSelector(data, monthly);

    } catch (error) {

        console.error(error);

        document.getElementById("chart").replaceChildren();
        document.getElementById("legend").replaceChildren();
        document.getElementById("period").textContent = "";

        errorElement.textContent = error.message;
    }
}

document.getElementById("csv-file")
    .addEventListener("change", async event => {

        const file = event.target.files[0];

        if (!file) return;

        await main(file);
    });
