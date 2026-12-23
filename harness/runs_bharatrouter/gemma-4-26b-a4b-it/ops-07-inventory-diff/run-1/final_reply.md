The comparison between `inventory_v1.csv` and `inventory_v2.csv` has been completed. The results have been written to `inventory_diff.json`.

The output includes:
- **added**: SKUs present in v2 but not in v1 (e.g., SKU-51, SKU-52).
- **removed**: SKUs present in v1 but not in v2 (e.g., SKU-48, SKU-49, SKU-50).
- **price_changed**: SKUs present in both where the price differs (e.g., SKU-1 through SKU-5).

You can find the detailed breakdown in `inventory_diff.json`.