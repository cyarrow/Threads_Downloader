# 3D 素材

App 裡 `app/assets/art/` 的圖都從這裡算出來。

1. `pip install bpy`（Python 3.13）、`pip install pillow numpy`。
2. `python scenes.py <名稱> <資料夾>/<名稱>.png`，名稱有 `prints`、`done`、`ribbon`、`tag-<小物 id>`。加 `draft` 是快速低畫質。全部重算約 7 分鐘。
3. `python export.py <資料夾>`：裁切、修掉陰影邊緣、轉成 WebP，並畫出桌面底圖。

`lightbox` 是沒有採用的方向 B，只用在草圖。
