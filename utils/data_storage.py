"""
数据存储工具模块
"""

import json
import os
import re
import shutil
from datetime import datetime, timedelta
from typing import List, Dict


def save_to_json(data: Dict, file_path: str) -> bool:
    """
    保存数据到JSON文件

    Args:
        data: 要保存的数据
        file_path: 文件路径

    Returns:
        bool: 是否成功
    """
    try:
        os.makedirs(os.path.dirname(file_path), exist_ok=True)
        with open(file_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        return True
    except Exception as e:
        print(f"保存JSON文件失败: {e}")
        return False


def load_from_json(file_path: str) -> Dict:
    """
    从JSON文件加载数据

    Args:
        file_path: 文件路径

    Returns:
        Dict: 加载的数据，失败返回空字典
    """
    try:
        if not os.path.exists(file_path):
            return {}
        with open(file_path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:
        print(f"加载JSON文件失败: {e}")
        return {}


def get_data_file_path(date_str: str, platform: str, category: str, base_dir: str, country: str = "us") -> str:
    """
    获取数据文件路径

    Args:
        date_str: 日期字符串（YYYY-MM-DD）
        platform: 平台（app_store / google_play）
        category: 分类
        base_dir: 基础目录
        country: 国家代码（us / jp / kr），默认 us（兼容历史路径）

    Returns:
        str: 文件路径
    """
    if not country or country == "us":
        return os.path.join(base_dir, "raw", date_str, platform, f"{category}.json")
    return os.path.join(base_dir, "raw", date_str, country, platform, f"{category}.json")


_DATE_DIR_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_DATE_JSON_PATTERN = re.compile(r"^(\d{4}-\d{2}-\d{2})\.json$")


def cleanup_old_data(base_dir: str, reference_date: str, retention_days: int = 30) -> Dict[str, List[str]]:
    """
    清理早于 reference_date 前 retention_days 天的历史数据（raw 目录与 new_apps 文件），
    并同步更新 dates.json。

    Args:
        base_dir: data 目录路径
        reference_date: 基准日期（YYYY-MM-DD），通常为当天产出数据的日期
        retention_days: 保留天数，默认 30 天

    Returns:
        Dict[str, List[str]]: 被删除的 raw 日期与 new_apps 日期列表
    """
    cutoff = datetime.strptime(reference_date, "%Y-%m-%d").date() - timedelta(days=retention_days)
    removed_raw: List[str] = []
    removed_new_apps: List[str] = []

    # 1. 清理 data/raw/{YYYY-MM-DD}/
    raw_dir = os.path.join(base_dir, "raw")
    if os.path.isdir(raw_dir):
        remaining_raw_dates = []
        for entry in os.listdir(raw_dir):
            if not _DATE_DIR_PATTERN.match(entry):
                continue
            full_path = os.path.join(raw_dir, entry)
            if not os.path.isdir(full_path):
                continue
            try:
                entry_date = datetime.strptime(entry, "%Y-%m-%d").date()
            except ValueError:
                continue
            if entry_date < cutoff:
                shutil.rmtree(full_path, ignore_errors=True)
                removed_raw.append(entry)
            else:
                remaining_raw_dates.append(entry)

        remaining_raw_dates.sort(reverse=True)
        save_to_json({"dates": remaining_raw_dates}, os.path.join(raw_dir, "dates.json"))

    # 2. 清理 data/new_apps/{YYYY-MM-DD}.json
    new_apps_dir = os.path.join(base_dir, "new_apps")
    if os.path.isdir(new_apps_dir):
        remaining_new_apps_dates = []
        for entry in os.listdir(new_apps_dir):
            match = _DATE_JSON_PATTERN.match(entry)
            if not match:
                continue
            date_part = match.group(1)
            full_path = os.path.join(new_apps_dir, entry)
            try:
                entry_date = datetime.strptime(date_part, "%Y-%m-%d").date()
            except ValueError:
                continue
            if entry_date < cutoff:
                try:
                    os.remove(full_path)
                    removed_new_apps.append(date_part)
                except OSError:
                    pass
            else:
                remaining_new_apps_dates.append(date_part)

        remaining_new_apps_dates.sort(reverse=True)
        save_to_json({"dates": remaining_new_apps_dates}, os.path.join(new_apps_dir, "dates.json"))

    if removed_raw or removed_new_apps:
        print(
            f"✓ 已自动清理 {retention_days} 天前（<{cutoff.isoformat()}）的历史数据: "
            f"raw {len(removed_raw)} 天, new_apps {len(removed_new_apps)} 天"
        )

    return {"raw": sorted(removed_raw), "new_apps": sorted(removed_new_apps)}
