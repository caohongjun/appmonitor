// 公共函数

// 获取所有可用的日期
async function getAvailableDates() {
    try {
        // 使用 API 获取实际存在的日期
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

// 格式化日期显示
function formatDate(dateStr) {
    const date = new Date(dateStr);
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    const weekday = weekdays[date.getDay()];
    return `${month}月${day}日 (${weekday})`;
}

// 加载JSON数据
async function loadJSON(path) {
    try {
        const response = await fetch(path);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        return await response.json();
    } catch (error) {
        console.error('加载数据失败:', path, error);
        return null;
    }
}

// 渲染日期导航
function renderDateNav(dates, currentDate, onDateClick) {
    const dateList = document.querySelector('.date-list');
    if (!dateList) return;

    dateList.innerHTML = dates.map(date => `
        <li class="date-item ${date === currentDate ? 'active' : ''}"
            onclick="window.location.href='?date=${date}'">
            ${formatDate(date)}
            ${date === currentDate ? ' ✓' : ''}
        </li>
    `).join('');
}

// 获取URL参数
function getQueryParam(param) {
    const params = new URLSearchParams(window.location.search);
    return params.get(param);
}

// 获取今天的日期字符串
function getTodayString() {
    return new Date().toISOString().split('T')[0];
}

// 显示Toast提示消息
function showToast(message, type = 'info') {
    // 检查是否已存在toast容器
    let toastContainer = document.querySelector('.toast-container');
    
    if (!toastContainer) {
        // 创建toast容器
        toastContainer = document.createElement('div');
        toastContainer.className = 'toast-container';
        toastContainer.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            z-index: 9999;
            max-width: 300px;
        `;
        document.body.appendChild(toastContainer);
    }

    // 创建toast元素
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    toast.style.cssText = `
        background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#3b82f6'};
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        margin-bottom: 10px;
        box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        animation: slideIn 0.3s ease;
    `;

    toastContainer.appendChild(toast);

    // 3秒后移除
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 3000);
}

// 复制应用名称到剪贴板
async function copyAppName(name) {
    if (!name) return;
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(name);
        } else {
            const textarea = document.createElement('textarea');
            textarea.value = name;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
        }
        showToast(`已复制: ${name}`, 'success');
    } catch (error) {
        console.error('复制失败:', error);
        showToast('复制失败，请手动复制', 'error');
    }
}

// 清理 Google Play 应用链接中的 hl、gl 参数
function cleanStoreUrl(url) {
    if (!url || !url.includes('play.google.com/store/apps/details')) return url || '';
    try {
        const parsed = new URL(url);
        parsed.searchParams.delete('hl');
        parsed.searchParams.delete('gl');
        return parsed.toString();
    } catch (e) {
        return url.replace(/[&?](hl|gl)=[^&]*/g, '');
    }
}
