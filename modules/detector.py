"""
模块2：新产品识别主程序
从当日各国家、各商店、各分类榜单数据中筛选本年上架的新产品，
按应用去重并合并分类（排名取最高排名），默认按上架时间倒序输出。
"""

import sys
import os
import argparse
import json
from datetime import datetime
from typing import List, Dict

# 添加项目根目录到路径
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config_simple import (
    APP_STORE_CATEGORIES,
    GOOGLE_PLAY_CATEGORIES,
    COUNTRIES,
    DATA_DIR,
    LOG_DIR
)
from utils.logger import setup_logger
from utils.data_storage import load_from_json, save_to_json, get_data_file_path, cleanup_old_data
from utils.date_utils import get_today, is_valid_date


class NewAppDetector:
    """新产品识别器（筛选本年上架产品）"""

    def __init__(self, date_str=None):
        """
        初始化识别器

        Args:
            date_str: 日期字符串（YYYY-MM-DD），默认今天
        """
        self.date = date_str or get_today()
        self.target_year = self.date[:4]
        self.logger = setup_logger(
            "detector",
            os.path.join(LOG_DIR, "detector.log")
        )

    def load_ranking_data(self, date_str: str, platform: str, category: str, country: str = "us") -> List[Dict]:
        """
        加载指定日期的榜单数据

        Args:
            date_str: 日期字符串
            platform: 平台（app_store / google_play）
            category: 分类key
            country: 国家代码（us / jp / kr）

        Returns:
            List[Dict]: 应用列表
        """
        file_path = get_data_file_path(date_str, platform, category, DATA_DIR, country=country)
        data = load_from_json(file_path)
        if not data:
            return []
        return data.get("apps", [])

    def is_released_in_target_year(self, release_date: str) -> bool:
        """
        判断上架时间是否属于本年（target_year）

        支持 YYYY/MM/DD、YYYY-MM-DD 或包含 4 位年份前缀的格式。
        """
        if not release_date or not isinstance(release_date, str):
            return False
        s = release_date.strip()
        return s.startswith(f"{self.target_year}/") or s.startswith(f"{self.target_year}-")

    def _merge_apps_by_id(self, apps_by_category: List[Dict], country_code: str) -> List[Dict]:
        """
        对同一国家、同一平台下多个分类榜单的本年上架产品按 app_id 去重：
        - 分类合并展示（去重，具体分类在前、「总体」在后，用「、」连接）
        - 排名取所有出现榜单中的最高排名（最小数字）
        """
        merged: Dict[str, Dict] = {}

        for app in apps_by_category:
            app_id = app.get("app_id") or app.get("name")
            if not app_id:
                continue

            cat_name = app.get("category") or ""
            rank = app.get("rank")

            if app_id not in merged:
                item = dict(app)
                item["country"] = country_code
                item["categories"] = [cat_name] if cat_name else []
                merged[app_id] = item
            else:
                existing = merged[app_id]
                if cat_name and cat_name not in existing["categories"]:
                    existing["categories"].append(cat_name)

                # 取最高排名（数字越小排名越高）
                if isinstance(rank, int) and rank > 0:
                    existing_rank = existing.get("rank")
                    if not isinstance(existing_rank, int) or existing_rank <= 0 or rank < existing_rank:
                        existing["rank"] = rank

                # 补齐可能缺失的字段
                if not existing.get("icon_url") and app.get("icon_url"):
                    existing["icon_url"] = app["icon_url"]
                if not existing.get("developer") and app.get("developer"):
                    existing["developer"] = app["developer"]
                if (not existing.get("rating")) and app.get("rating"):
                    existing["rating"] = app["rating"]
                if (not existing.get("rating_count")) and app.get("rating_count"):
                    existing["rating_count"] = app["rating_count"]
                if not existing.get("store_url") and app.get("store_url"):
                    existing["store_url"] = app["store_url"]

        result = []
        for item in merged.values():
            cats = item.get("categories", [])
            # 具体分类排前面，「总体」放后面
            specific = [c for c in cats if c != "总体"]
            ordered_cats = specific + (["总体"] if "总体" in cats else [])
            item["categories"] = ordered_cats
            item["category"] = "、".join(ordered_cats) if ordered_cats else "-"
            result.append(item)

        return result

    def detect_all_platforms(self) -> Dict:
        """
        汇总所有国家、所有平台、所有分类榜单中本年上架的新产品
        """
        self.logger.info("=" * 60)
        self.logger.info("新产品识别（本年上架）")
        self.logger.info(f"数据日期: {self.date} | 目标年份: {self.target_year}")
        self.logger.info("=" * 60)

        all_new_apps: List[Dict] = []

        platform_configs = [
            ("app_store", "App Store", APP_STORE_CATEGORIES),
            ("google_play", "Google Play", GOOGLE_PLAY_CATEGORIES),
        ]

        for country_code, country_info in COUNTRIES.items():
            country_name = country_info["name_cn"]
            self.logger.info(f"--- 扫描国家: {country_name} ({country_code}) ---")

            for platform_key, platform_name, cat_map in platform_configs:
                raw_year_apps: List[Dict] = []

                for category_key, category_info in cat_map.items():
                    category_name = category_info["name_cn"]
                    apps = self.load_ranking_data(self.date, platform_key, category_key, country=country_code)
                    if not apps:
                        continue

                    for app in apps:
                        if self.is_released_in_target_year(app.get("release_date", "")):
                            app_copy = dict(app)
                            app_copy["platform"] = app_copy.get("platform") or platform_name
                            app_copy["category"] = app_copy.get("category") or category_name
                            raw_year_apps.append(app_copy)

                merged_apps = self._merge_apps_by_id(raw_year_apps, country_code)
                self.logger.info(
                    f"[{country_name}] {platform_name} - 本年上架产品去重后共 {len(merged_apps)} 个"
                )
                all_new_apps.extend(merged_apps)

        # 默认按上架时间倒序排列（同日期按排名升序）
        all_new_apps.sort(
            key=lambda a: (a.get("release_date") or "", -(a.get("rank") or 9999)),
            reverse=True
        )

        result = {
            "date": self.date,
            "year": self.target_year,
            "total_count": len(all_new_apps),
            "new_apps": all_new_apps,
            "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }

        output_file = os.path.join(DATA_DIR, "new_apps", f"{self.date}.json")
        if save_to_json(result, output_file):
            self.logger.info(f"结果已保存: {output_file}")
        else:
            self.logger.error("结果保存失败")

        self.logger.info("=" * 60)
        self.logger.info(f"识别完成，共筛选出 {len(all_new_apps)} 个 {self.target_year} 年上架产品")
        self.logger.info("=" * 60)

        return result

    def run(self, force=False):
        """
        运行识别器（保留 force 参数以兼容旧调用方式）
        """
        start_time = datetime.now()
        self.detect_all_platforms()
        duration = (datetime.now() - start_time).total_seconds()
        self.logger.info(f"耗时: {duration:.1f} 秒")


def update_new_apps_dates_json(date_str):
    """
    更新 new_apps/dates.json 文件，添加新日期
    """
    dates_file = os.path.join(DATA_DIR, "new_apps", "dates.json")

    dates = []
    if os.path.exists(dates_file):
        try:
            with open(dates_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
                dates = data.get('dates', [])
        except Exception as e:
            print(f"读取new_apps/dates.json失败: {e}")

    if date_str not in dates:
        dates.insert(0, date_str)
        dates = sorted(set(dates), reverse=True)[:30]
        try:
            os.makedirs(os.path.dirname(dates_file), exist_ok=True)
            with open(dates_file, 'w', encoding='utf-8') as f:
                json.dump({'dates': dates}, f, indent=2, ensure_ascii=False)
            print(f"✓ 已更新new_apps/dates.json，添加日期: {date_str}")
        except Exception as e:
            print(f"保存new_apps/dates.json失败: {e}")


def main():
    """主函数"""
    parser = argparse.ArgumentParser(
        description="模块2：新产品识别（筛选本年上架产品）",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
使用示例:
  python detector.py                    # 识别今天榜单中本年上架的新产品
  python detector.py --date 2026-10-30  # 识别指定日期
        """
    )

    parser.add_argument(
        "--date",
        type=str,
        help="指定日期（YYYY-MM-DD），默认今天"
    )

    parser.add_argument(
        "--force",
        action="store_true",
        help="兼容保留参数"
    )

    args = parser.parse_args()

    if args.date and not is_valid_date(args.date):
        print(f"错误: 无效的日期格式: {args.date}")
        print("请使用格式: YYYY-MM-DD")
        sys.exit(1)

    detector = NewAppDetector(args.date)
    detector.run(force=args.force)
    update_new_apps_dates_json(detector.date)
    cleanup_old_data(DATA_DIR, detector.date, retention_days=30)


if __name__ == "__main__":
    main()
