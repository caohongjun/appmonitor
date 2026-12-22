// 首页 JavaScript

function checkAndGoToScraper() {
    window.location.href = 'scraper.html';
}

function checkAndRunDetector() {
    window.location.href = 'detector.html';
}

// 加载最新数据日期
async function loadLatestDate() {
    const dates = await getAvailableDates();
    const latestText = dates.length > 0 ? formatDate(dates[0]) : '暂无数据';

    const m1 = document.getElementById('module1-date');
    const m2 = document.getElementById('module2-date');
    if (m1) m1.textContent = latestText;
    if (m2) m2.textContent = latestText;
}

// 获取可用的榜单日期列表
async function getAvailableDates() {
    try {
        const datesResponse = await fetch('../data/raw/dates.json');
        if (datesResponse.ok) {
            const datesData = await datesResponse.json();
            return datesData.dates || [];
        }

        const response = await fetch('/api/dates');
        if (response.ok) {
            const data = await response.json();
            return data.dates || [];
        }
        return [];
    } catch (error) {
        console.error('获取日期列表失败:', error);
        return [];
    }
}

document.addEventListener('DOMContentLoaded', () => {
    loadLatestDate();
});
