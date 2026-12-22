// 主页JavaScript - 本地版本

// 跳转到榜单页面（当天数据未爬取时，scraper.html 内部会自动回退到最近1天可用数据）
function checkAndGoToScraper() {
    window.location.href = 'scraper.html';
}

// 跳转到新上榜产品页面（当天数据未爬取时，detector.html 内部会自动回退到最近1天可用数据）
function checkAndRunDetector() {
    window.location.href = 'detector.html';
}

// 加载统计数据
async function loadStats() {
    try {
        // 获取数据天数
        const dates = await getAvailableDates();
        console.log('可用日期列表:', dates);
        document.getElementById('total-dates').textContent = dates.length;

        // 加载模块1日期（最新爬取日期）
        if (dates.length > 0) {
            const latestScrapeDate = dates[0];
            document.getElementById('module1-date').textContent = formatDate(latestScrapeDate);
        } else {
            document.getElementById('module1-date').textContent = '暂无数据';
        }

        // 加载模块2日期（最新新上榜产品检测日期，当天未检测则回退到最近1天）
        let latestNewAppsDate = null;
        try {
            const naDatesResponse = await fetch('../data/new_apps/dates.json');
            let module2Date = '暂无';
            if (naDatesResponse.ok) {
                const naDatesData = await naDatesResponse.json();
                if (naDatesData.dates && naDatesData.dates.length > 0) {
                    latestNewAppsDate = naDatesData.dates[0];
                    module2Date = formatDate(latestNewAppsDate);
                }
            }
            document.getElementById('module2-date').textContent = module2Date;
        } catch (e) {
            document.getElementById('module2-date').textContent = '暂无';
        }

        // 获取最新一天的应用总数
        if (dates.length > 0) {
            const latestDate = dates[0];
            console.log('最新日期:', latestDate);
            let totalApps = 0;

            // App Store
            const appStoreCategories = ['health_fitness', 'social', 'lifestyle', 'games'];
            for (const category of appStoreCategories) {
                const data = await loadJSON(`../data/raw/${latestDate}/app_store/${category}.json`);
                if (data && data.apps) {
                    console.log(`App Store ${category}:`, data.apps.length, '个应用');
                    totalApps += data.apps.length;
                }
            }

            // Google Play
            const googlePlayCategories = ['health_fitness', 'social', 'lifestyle', 'games', 'dating', 'tools'];
            for (const category of googlePlayCategories) {
                const data = await loadJSON(`../data/raw/${latestDate}/google_play/${category}.json`);
                if (data && data.apps) {
                    console.log(`Google Play ${category}:`, data.apps.length, '个应用');
                    totalApps += data.apps.length;
                }
            }

            console.log('总应用数:', totalApps);
            document.getElementById('total-apps').textContent = totalApps;
        }

        // 获取本年新产品数（用最新可用检测日期的数据，当天未检测则回退到最近1天）
        const newAppsData = latestNewAppsDate ? await loadJSON(`../data/new_apps/${latestNewAppsDate}.json`) : null;
        if (newAppsData) {
            document.getElementById('new-apps').textContent = newAppsData.total_count || 0;
        }

    } catch (error) {
        console.error('加载统计数据失败:', error);
    }
}

// 获取可用的日期列表
async function getAvailableDates() {
    try {
        // 优先尝试从dates.json读取（适用于GitHub Pages）
        const datesResponse = await fetch('../data/raw/dates.json');
        if (datesResponse.ok) {
            const datesData = await datesResponse.json();
            console.log('从dates.json读取日期:', datesData.dates);
            return datesData.dates;
        }
        
        // 如果dates.json不存在，尝试获取目录列表（适用于本地开发服务器）
        const response = await fetch('../data/raw');
        const text = await response.text();
        console.log('目录列表HTML:', text);
        
        // 解析目录列表
        const dates = [];
        // 修复正则表达式，匹配 Python HTTP 服务器的目录格式
        const regex = /href="([0-9]{4}-[0-9]{2}-[0-9]{2})\/"/g;
        let match;
        while ((match = regex.exec(text)) !== null) {
            dates.push(match[1]);
        }
        
        console.log('解析出的日期:', dates);
        return dates.sort().reverse();
    } catch (error) {
        console.error('获取日期列表失败:', error);
        return [];
    }
}

// 加载 JSON 数据
async function loadJSON(url) {
    try {
        const response = await fetch(url);
        if (response.ok) {
            return await response.json();
        }
        return null;
    } catch (error) {
        console.error('加载 JSON 失败:', url, error);
        return null;
    }
}

// 页面加载完成后执行
document.addEventListener('DOMContentLoaded', () => {
    loadStats();
});