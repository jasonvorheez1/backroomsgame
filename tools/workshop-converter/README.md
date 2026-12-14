# WorkshopWorks converter — status and findings (nothing here is wired into the game)

Verified on 2026-12-14 against real Workshop items (app 394690):
* Browse + metadata work key-less (`/api/workshop/*` in server.js).
* `download.js` (npm `steam-user`, anonymous login) fetched item 1936478252 (3.1 MB): `asset.json` + `asset.plymodel`.
  SteamCMD cannot run in this sandbox (32-bit binary) and Websim's backend cannot open Steam CM sockets, so a downloader must be an
  external service (Node + steam-user). Keep any Steam credentials only in that service.
* `asset.plymodel`: proprietary container, magic `MODL`, version 2, with a section table, the standard Tower skeleton
  (UE-style bones: pelvis, spine_01..03, clavicle_*, upperarm_*, thigh_*, calf_*, ball_*, finger and twist bones) and embedded PNG
  textures. Mesh sections are undocumented. `asset.json` holds material settings and wearable offsets (Unreal-style transforms).
* No converter exists in this repo. Redistributing or converting other creators' models needs their permission and compliance with
  the Steam Subscriber Agreement / Tower Unite Workshop rules, so conversion is gated on authorization:
  creators attach a GLB exported from their own Blender source (Tower rig v3) in the avatar browser.
