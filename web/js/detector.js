// 新产品识别页面 JavaScript（筛选本年上架产品）

let currentDate = getQueryParam('date') || getTodayString();
let currentPlatform = 'app_store';
let currentCountry = 'us';
let currentCategory = '';
let availableCategories = [];
let allNewApps = []; // 存储所选日期的新产品数据
let currentSort = { column: 'release_date', order: 'desc' }; // 默认按上架时间倒序
let filteredApps = []; // 当前平台、国家和分类筛选后的应用数据

const platformNames = {
    'app_store': 'App Store',
    'google_play': 'Google Play'
};

const countryNames = {
    'us': '美国',
    'jp': '日本',
    'kr': '韩国'
};

// 初始化页面
async function init() {
    // 加载日期列表
    const dates = await getNewAppsDate();

    // 若当天数据还没生成，则回退到最新的可用日期
    const hasData = dates.includes(currentDate);
    if (!hasData && dates.length > 0) {
        currentDate = dates[0];
    }

    renderDateList(dates);

    // 平台Tab切换
    document.querySelectorAll('#platformTabs .tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('#platformTabs .tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentPlatform = tab.dataset.platform;
            loadData();
        });
    });

    // 国家Tab切换
    document.querySelectorAll('#countryTabs .tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('#countryTabs .tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentCountry = tab.dataset.country;
            loadData();
        });
    });

    // 加载数据
    loadData();
}

// 榜单分类文件名，与当天 raw 目录中的文件对应
const rankingCategories = {
    'app_store': [
        'overall', 'health_fitness', 'social', 'lifestyle', 'games', 'education',
        'productivity', 'utilities', 'entertainment', 'photo_video', 'travel',
        'graphics_design', 'books', 'shopping', 'business', 'sports', 'weather',
        'news', 'music'
    ],
    'google_play': [
        'overall', 'tools', 'health_fitness', 'travel_local', 'social', 'productivity',
        'lifestyle', 'games', 'entertainment', 'dating', 'personalization', 'shopping',
        'events', 'family', 'house_home', 'comics', 'beauty', 'business', 'photography',
        'video_players', 'books_reference', 'sports', 'weather', 'medical', 'art_design',
        'music_audio', 'parenting'
    ]
};

// 获取有榜单数据的日期（新产品从当天榜单筛选，日期与榜单一致）
async function getNewAppsDate() {
    const dates = [];

    try {
        const datesResponse = await fetch('../data/raw/dates.json');
        if (datesResponse.ok) {
            const datesData = await datesResponse.json();
            dates.push(...(datesData.dates || []));
            return dates;
        }

        const response = await fetch('/api/dates');
        if (response.ok) {
            const data = await response.json();
            dates.push(...(data.dates || []));
        }
    } catch (e) {
        // 忽略错误
    }

    return dates;
}

async function loadRankingFile(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) return null;
        return await response.json();
    } catch (e) {
        return null;
    }
}

// 渲染日期列表
function renderDateList(dates) {
    const dateList = document.getElementById('dateList');
    if (dates.length === 0) {
        dateList.innerHTML = '<li style="padding: 15px; color: #6b7280;">暂无数据</li>';
        return;
    }

    dateList.innerHTML = dates.map(date => `
        <li class="date-item ${date === currentDate ? 'active' : ''}"
            onclick="changeDate('${date}')">
            ${formatDate(date)}
        </li>
    `).join('');
}

// 切换日期
async function changeDate(date) {
    currentDate = date;
    const dates = await getNewAppsDate();
    renderDateList(dates);
    loadData();
}

// 兼容旧版 new_apps JSON：若无 year 字段，前端按本年上架筛选并去重合并分类
function normalizeYearApps(apps, targetYear) {
    const merged = new Map();
    for (const app of apps) {
        const rd = (app.release_date || '').trim();
        if (!(rd.startsWith(`${targetYear}/`) || rd.startsWith(`${targetYear}-`))) {
            continue;
        }
        const key = `${app.country || 'us'}|${app.platform}|${app.app_id || app.name}`;
        const cat = app.category || '';
        if (!merged.has(key)) {
            merged.set(key, {
                ...app,
                country: app.country || 'us',
                _cats: cat ? [cat] : []
            });
        } else {
            const existing = merged.get(key);
            if (cat && !existing._cats.includes(cat)) {
                existing._cats.push(cat);
            }
            if (typeof app.rank === 'number' && app.rank > 0 && (!existing.rank || app.rank < existing.rank)) {
                existing.rank = app.rank;
            }
        }
    }
    return Array.from(merged.values()).map(item => {
        const specific = item._cats.filter(c => c !== '总体');
        const ordered = item._cats.includes('总体') ? [...specific, '总体'] : specific;
        return {
            ...item,
            categories: ordered,
            category: ordered.length > 0 ? ordered.join('、') : (item.category || '-')
        };
    });
}

// 渲染有数据的分类筛选器
function renderCategoryTabs(categoryCounts) {
    const container = document.getElementById('categoryTabs');
    if (!container) return;

    if (availableCategories.length === 0) {
        container.innerHTML = '';
        container.style.display = 'none';
        return;
    }

    container.style.display = 'flex';
    container.innerHTML = availableCategories.map(cat => `
        <div class="tab ${cat === currentCategory ? 'active' : ''}" data-category="${cat}">
            ${cat} (${categoryCounts[cat] || 0})
        </div>
    `).join('');

    container.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
            currentCategory = tab.dataset.category;
            container.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            filterAndRenderByCategory();
        });
    });
}

// 按当前分类筛选并渲染表格
function filterAndRenderByCategory() {
    const platformName = platformNames[currentPlatform];
    const countryName = countryNames[currentCountry] || currentCountry;
    const targetYear = currentDate.slice(0, 4);

    filteredApps = allNewApps.filter(app =>
        Array.isArray(app.categories)
            ? app.categories.includes(currentCategory)
            : (app.category || '').split('、').includes(currentCategory)
    );

    applyDetectorSort();
    renderDetectorTable(platformName, countryName, targetYear);
}

// 加载数据：读取当天该国家、该商店的全部分类榜单，筛出本年上架产品
async function loadData() {
    const content = document.getElementById('dataContent');
    content.innerHTML = '<div class="loading">加载中...</div>';

    const platformName = platformNames[currentPlatform];
    const countryName = countryNames[currentCountry] || currentCountry;
    const targetYear = currentDate.slice(0, 4);

    const currentDateEl = document.getElementById('currentDate');
    const yearScopeEl = document.getElementById('yearScope');
    if (currentDateEl) {
        currentDateEl.textContent = `日期: ${formatDate(currentDate)}`;
    }
    if (yearScopeEl) {
        yearScopeEl.textContent = `筛选: ${targetYear}年上架`;
    }

    try {
        const countryPrefix = currentCountry === 'us' ? '' : `${currentCountry}/`;
        const categories = rankingCategories[currentPlatform] || [];
        const files = await Promise.all(categories.map(category =>
            loadRankingFile(`../data/raw/${currentDate}/${countryPrefix}${currentPlatform}/${category}.json`)
        ));

        const loaded = files.filter(data => data && Array.isArray(data.apps));
        if (loaded.length === 0) {
            allNewApps = [];
            filteredApps = [];
            availableCategories = [];
            currentCategory = '';
            renderCategoryTabs({});
            content.innerHTML = `<p style="color: #6b7280; padding: 40px; text-align: center;">该日期暂无 ${platformName} · ${countryName} 的榜单数据</p>`;
            return;
        }

        const apps = [];
        loaded.forEach(data => {
            data.apps.forEach(app => {
                apps.push({
                    ...app,
                    platform: app.platform || platformName,
                    country: currentCountry,
                    category: app.category || data.category || ''
                });
            });
        });

        allNewApps = normalizeYearApps(apps, targetYear);

        if (allNewApps.length === 0) {
            filteredApps = [];
            availableCategories = [];
            currentCategory = '';
            renderCategoryTabs({});
            content.innerHTML = `<p style="color: #6b7280; padding: 40px; text-align: center;">🎉 ${platformName} · ${countryName} 暂无 ${targetYear} 年上架的新产品</p>`;
            return;
        }

        // 统计有数据的分类
        const categoryCounts = {};
        allNewApps.forEach(app => {
            const cats = Array.isArray(app.categories) ? app.categories : [];
            cats.forEach(cat => {
                if (cat) {
                    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
                }
            });
        });
        availableCategories = Object.keys(categoryCounts);
        const overallIndex = availableCategories.indexOf('总体');
        if (overallIndex > 0) {
            availableCategories.splice(overallIndex, 1);
            availableCategories.unshift('总体');
        }

        // 默认选中「游戏」；若「游戏」无数据，则随机默认一个有数据的分类
        if (availableCategories.includes('游戏')) {
            currentCategory = '游戏';
        } else if (availableCategories.length > 0) {
            const randomIndex = Math.floor(Math.random() * availableCategories.length);
            currentCategory = availableCategories[randomIndex];
        } else {
            currentCategory = '';
        }

        renderCategoryTabs(categoryCounts);
        currentSort = { column: 'release_date', order: 'desc' };
        filterAndRenderByCategory();
    } catch (error) {
        content.innerHTML = '<p style="color: red; padding: 20px;">加载失败，请检查数据文件</p>';
        console.error('加载数据失败:', error);
    }
}

// 执行当前排序
function applyDetectorSort() {
    const { column, order } = currentSort;
    if (!column) return;

    filteredApps.sort((a, b) => {
        let valueA, valueB;

        if (column === 'release_date') {
            valueA = a.release_date || '';
            valueB = b.release_date || '';
            if (!valueA && !valueB) return (a.rank || 9999) - (b.rank || 9999);
            if (!valueA) return 1;
            if (!valueB) return -1;
            if (valueA === valueB) return (a.rank || 9999) - (b.rank || 9999);
            return order === 'asc'
                ? valueA.localeCompare(valueB)
                : valueB.localeCompare(valueA);
        }

        if (column === 'rating') {
            valueA = Number(a.rating) || 0;
            valueB = Number(b.rating) || 0;
            if (valueA === valueB) return (b.rating_count || 0) - (a.rating_count || 0);
            return order === 'asc' ? valueA - valueB : valueB - valueA;
        }

        if (column === 'rating_count') {
            valueA = Number(a.rating_count) || 0;
            valueB = Number(b.rating_count) || 0;
            if (valueA === valueB) return (b.rating || 0) - (a.rating || 0);
            return order === 'asc' ? valueA - valueB : valueB - valueA;
        }

        if (column === 'category') {
            valueA = a.category || '';
            valueB = b.category || '';
            const cmp = valueA.localeCompare(valueB, 'zh-CN');
            if (cmp === 0) return (b.release_date || '').localeCompare(a.release_date || '');
            return order === 'asc' ? cmp : -cmp;
        }

        return 0;
    });
}

// 表格排序入口（支持上架时间、评分、评价数、分类）
function sortDetectorTable(column) {
    if (currentSort.column === column) {
        currentSort.order = currentSort.order === 'asc' ? 'desc' : 'asc';
    } else {
        currentSort.column = column;
        // 分类默认升序，上架时间/评分/评价数默认降序
        currentSort.order = column === 'category' ? 'asc' : 'desc';
    }

    applyDetectorSort();

    const platformName = platformNames[currentPlatform];
    const countryName = countryNames[currentCountry] || currentCountry;
    const targetYear = currentDate.slice(0, 4);
    renderDetectorTable(platformName, countryName, targetYear);
}

// 渲染新产品表格
function renderDetectorTable(platformName, countryName, targetYear) {
    const content = document.getElementById('dataContent');

    if (filteredApps.length === 0) {
        content.innerHTML = `
            <div class="data-table">
                <p style="padding: 40px; text-align: center; color: #6b7280;">
                    🎉 ${platformName} · ${countryName} 暂无 ${targetYear} 年上架的新产品
                </p>
            </div>
        `;
        return;
    }

    const sortIndicator = (col) => {
        if (currentSort.column === col) {
            return currentSort.order === 'asc' ? ' ↑' : ' ↓';
        }
        return '';
    };

    const html = `
        <div class="data-table">
            <h4>${platformName} · ${countryName}${currentCategory ? ` · ${currentCategory}` : ''} - ${targetYear}年新产品 (${filteredApps.length}个)</h4>
            <table>
                <thead>
                    <tr>
                        <th>排名</th>
                        <th>图标</th>
                        <th>应用名称</th>
                        <th class="sortable" onclick="sortDetectorTable('category')">分类${sortIndicator('category')}</th>
                        <th>开发者</th>
                        <th class="sortable" onclick="sortDetectorTable('release_date')">上架时间${sortIndicator('release_date')}</th>
                        <th class="sortable" onclick="sortDetectorTable('rating')">评分${sortIndicator('rating')}</th>
                        <th class="sortable" onclick="sortDetectorTable('rating_count')">评价数${sortIndicator('rating_count')}</th>
                        <th>链接</th>
                    </tr>
                </thead>
                <tbody>
                    ${filteredApps.map((app, index) => `
                        <tr>
                            <td><strong>#${app.rank || '-'}</strong></td>
                            <td>
                                <img src="${app.icon_url}"
                                     alt="${app.name}"
                                     class="app-icon"
                                     onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22><rect width=%2240%22 height=%2240%22 fill=%22%23ddd%22/></svg>'">
                            </td>
                            <td>
                                <div class="app-name clickable" onclick="copyAppName(this.textContent.trim())" title="点击复制应用名称">${app.name}</div>
                            </td>
                            <td><span class="app-category">${app.category || '-'}</span></td>
                            <td><div class="app-developer">${app.developer || '-'}</div></td>
                            <td>${app.release_date || '-'}</td>
                            <td>${app.rating ? Number(app.rating).toFixed(1) + ' ⭐' : '-'}</td>
                            <td>${app.rating_count ? Number(app.rating_count).toLocaleString() : '-'}</td>
                            <td>
                                <a href="${cleanStoreUrl(app.store_url)}" target="_blank" style="color: #667eea;">
                                    查看
                                </a>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
            <p style="text-align: center; padding: 15px; color: #6b7280;">共 ${filteredApps.length} 个新产品</p>
        </div>
    `;

    content.innerHTML = html;
}

// 页面加载完成后执行
document.addEventListener('DOMContentLoaded', () => {
    if (window.location.pathname.endsWith('detector.html') || window.location.pathname.includes('detector')) {
        init();
    }
});
