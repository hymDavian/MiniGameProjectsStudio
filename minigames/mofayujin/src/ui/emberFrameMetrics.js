// Deterministic crops of existing art. Source images remain unchanged.
// slice: cropped source px; border/padding: CSS px; order: top right bottom left.
// Missing slice/border/padding means aspect-fit background, not border-image.
// Switch image AND source slice per state; keep host size and CSS border/padding fixed.
export const EMBER_FRAME_SPECS = {
  "panel": {
    "id": "ui_layout_panel_bg",
    "path": "public/images/ui-layout/ui_layout_panel_bg.webp",
    "sourceId": "ui_panel_bg",
    "sourcePath": "public/images/ui/ui_panel_bg.webp",
    "sourceWidth": 512,
    "sourceHeight": 512,
    "crop": [
      58,
      66,
      396,
      381
    ],
    "outputWidth": 396,
    "outputHeight": 381,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      40,
      40,
      40,
      40
    ],
    "border": [
      9,
      9,
      9,
      9
    ],
    "padding": [
      12,
      14,
      12,
      14
    ]
  },
  "top": {
    "id": "ui_layout_top_bar",
    "path": "public/images/ui-layout/ui_layout_top_bar.webp",
    "sourceId": "ui_top_bar",
    "sourcePath": "public/images/ui/ui_top_bar.webp",
    "sourceWidth": 1920,
    "sourceHeight": 120,
    "crop": [
      109,
      31,
      1702,
      55
    ],
    "outputWidth": 1702,
    "outputHeight": 55,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      20,
      34,
      18,
      34
    ],
    "border": [
      6,
      8,
      6,
      8
    ],
    "padding": [
      8,
      12,
      8,
      12
    ]
  },
  "bottom": {
    "id": "ui_layout_bottom_bar",
    "path": "public/images/ui-layout/ui_layout_bottom_bar.webp",
    "sourceId": "ui_bottom_bar",
    "sourcePath": "public/images/ui/ui_bottom_bar.webp",
    "sourceWidth": 1920,
    "sourceHeight": 160,
    "crop": [
      119,
      23,
      1685,
      118
    ],
    "outputWidth": 1685,
    "outputHeight": 118,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      38,
      64,
      42,
      64
    ],
    "border": [
      8,
      10,
      11,
      10
    ],
    "padding": [
      10,
      12,
      12,
      12
    ]
  },
  "main": {
    "id": "ui_layout_btn_main_normal",
    "path": "public/images/ui-layout/ui_layout_btn_main_normal.webp",
    "sourceId": "ui_btn_main_normal",
    "sourcePath": "public/images/ui/ui_btn_main_normal.webp",
    "sourceWidth": 720,
    "sourceHeight": 240,
    "crop": [
      154,
      48,
      416,
      148
    ],
    "outputWidth": 416,
    "outputHeight": 148,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      28,
      78,
      30,
      78
    ],
    "border": [
      6,
      8,
      8,
      8
    ],
    "padding": [
      10,
      14,
      10,
      14
    ]
  },
  "main-pressed": {
    "id": "ui_layout_btn_main_pressed",
    "path": "public/images/ui-layout/ui_layout_btn_main_pressed.webp",
    "sourceId": "ui_btn_main_pressed",
    "sourcePath": "public/images/ui/ui_btn_main_pressed.webp",
    "sourceWidth": 720,
    "sourceHeight": 240,
    "crop": [
      204,
      59,
      312,
      122
    ],
    "outputWidth": 312,
    "outputHeight": 122,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      26,
      64,
      28,
      64
    ],
    "border": [
      6,
      8,
      8,
      8
    ],
    "padding": [
      10,
      14,
      10,
      14
    ]
  },
  "main-disabled": {
    "id": "ui_layout_btn_main_disabled",
    "path": "public/images/ui-layout/ui_layout_btn_main_disabled.webp",
    "sourceId": "ui_btn_main_disabled",
    "sourcePath": "public/images/ui/ui_btn_main_disabled.webp",
    "sourceWidth": 720,
    "sourceHeight": 240,
    "crop": [
      120,
      41,
      480,
      159
    ],
    "outputWidth": 480,
    "outputHeight": 159,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      28,
      84,
      30,
      84
    ],
    "border": [
      6,
      8,
      8,
      8
    ],
    "padding": [
      10,
      14,
      10,
      14
    ]
  },
  "secondary": {
    "id": "ui_layout_btn_secondary_normal",
    "path": "public/images/ui-layout/ui_layout_btn_secondary_normal.webp",
    "sourceId": "ui_btn_secondary_normal",
    "sourcePath": "public/images/ui/ui_btn_secondary_normal.webp",
    "sourceWidth": 600,
    "sourceHeight": 200,
    "crop": [
      129,
      47,
      343,
      109
    ],
    "outputWidth": 343,
    "outputHeight": 109,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      28,
      58,
      24,
      58
    ],
    "border": [
      6,
      8,
      7,
      8
    ],
    "padding": [
      8,
      12,
      8,
      12
    ]
  },
  "secondary-pressed": {
    "id": "ui_layout_btn_secondary_pressed",
    "path": "public/images/ui-layout/ui_layout_btn_secondary_pressed.webp",
    "sourceId": "ui_btn_secondary_pressed",
    "sourcePath": "public/images/ui/ui_btn_secondary_pressed.webp",
    "sourceWidth": 600,
    "sourceHeight": 200,
    "crop": [
      53,
      37,
      495,
      127
    ],
    "outputWidth": 495,
    "outputHeight": 127,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      28,
      68,
      28,
      68
    ],
    "border": [
      6,
      8,
      7,
      8
    ],
    "padding": [
      8,
      12,
      8,
      12
    ]
  },
  "secondary-disabled": {
    "id": "ui_layout_btn_secondary_disabled",
    "path": "public/images/ui-layout/ui_layout_btn_secondary_disabled.webp",
    "sourceId": "ui_btn_secondary_disabled",
    "sourcePath": "public/images/ui/ui_btn_secondary_disabled.webp",
    "sourceWidth": 600,
    "sourceHeight": 200,
    "crop": [
      128,
      47,
      345,
      109
    ],
    "outputWidth": 345,
    "outputHeight": 109,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      28,
      58,
      24,
      58
    ],
    "border": [
      6,
      8,
      7,
      8
    ],
    "padding": [
      8,
      12,
      8,
      12
    ]
  },
  "core-slot": {
    "id": "ui_layout_bar_core_slot",
    "path": "public/images/ui-layout/ui_layout_bar_core_slot.webp",
    "sourceId": "ui_bar_core_slot",
    "sourcePath": "public/images/ui/ui_bar_core_slot.webp",
    "sourceWidth": 800,
    "sourceHeight": 96,
    "crop": [
      75,
      29,
      655,
      48
    ],
    "outputWidth": 655,
    "outputHeight": 48,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "core-fill": {
    "id": "ui_layout_bar_core_fill",
    "path": "public/images/ui-layout/ui_layout_bar_core_fill.webp",
    "sourceId": "ui_bar_core_fill",
    "sourcePath": "public/images/ui/ui_bar_core_fill.webp",
    "sourceWidth": 800,
    "sourceHeight": 96,
    "crop": [
      42,
      26,
      723,
      51
    ],
    "outputWidth": 723,
    "outputHeight": 51,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "harvest-slot": {
    "id": "ui_layout_bar_collect_slot",
    "path": "public/images/ui-layout/ui_layout_bar_collect_slot.webp",
    "sourceId": "ui_bar_collect_slot",
    "sourcePath": "public/images/ui/ui_bar_collect_slot.webp",
    "sourceWidth": 800,
    "sourceHeight": 96,
    "crop": [
      70,
      22,
      661,
      52
    ],
    "outputWidth": 661,
    "outputHeight": 52,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "harvest-fill": {
    "id": "ui_layout_bar_collect_fill",
    "path": "public/images/ui-layout/ui_layout_bar_collect_fill.webp",
    "sourceId": "ui_bar_collect_fill",
    "sourcePath": "public/images/ui/ui_bar_collect_fill.webp",
    "sourceWidth": 800,
    "sourceHeight": 96,
    "crop": [
      115,
      23,
      570,
      48
    ],
    "outputWidth": 570,
    "outputHeight": 48,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "relic-empty": {
    "id": "ui_layout_relic_slot_empty",
    "path": "public/images/ui-layout/ui_layout_relic_slot_empty.webp",
    "sourceId": "ui_relic_slot_empty",
    "sourcePath": "public/images/ui/ui_relic_slot_empty.webp",
    "sourceWidth": 256,
    "sourceHeight": 256,
    "crop": [
      42,
      37,
      173,
      182
    ],
    "outputWidth": 173,
    "outputHeight": 182,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "relic-filled": {
    "id": "ui_layout_relic_slot_filled",
    "path": "public/images/ui-layout/ui_layout_relic_slot_filled.webp",
    "sourceId": "ui_relic_slot_filled",
    "sourcePath": "public/images/ui/ui_relic_slot_filled.webp",
    "sourceWidth": 256,
    "sourceHeight": 256,
    "crop": [
      77,
      76,
      102,
      102
    ],
    "outputWidth": 102,
    "outputHeight": 102,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "ring-empty": {
    "id": "ui_layout_ring_slot_empty",
    "path": "public/images/ui-layout/ui_layout_ring_slot_empty.webp",
    "sourceId": "ui_ring_slot_empty",
    "sourcePath": "public/images/ui/ui_ring_slot_empty.webp",
    "sourceWidth": 192,
    "sourceHeight": 192,
    "crop": [
      55,
      54,
      82,
      84
    ],
    "outputWidth": 82,
    "outputHeight": 84,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "ring-used": {
    "id": "ui_layout_ring_slot_used",
    "path": "public/images/ui-layout/ui_layout_ring_slot_used.webp",
    "sourceId": "ui_ring_slot_used",
    "sourcePath": "public/images/ui/ui_ring_slot_used.webp",
    "sourceWidth": 192,
    "sourceHeight": 192,
    "crop": [
      55,
      54,
      82,
      84
    ],
    "outputWidth": 82,
    "outputHeight": 84,
    "threshold": 0,
    "renderMode": "aspect-fit-background"
  },
  "result-ok": {
    "id": "ui_layout_result_decor_ok",
    "path": "public/images/ui-layout/ui_layout_result_decor_ok.webp",
    "sourceId": "ui_result_decor_ok",
    "sourcePath": "public/images/ui/ui_result_decor_ok.webp",
    "sourceWidth": 1280,
    "sourceHeight": 800,
    "crop": [
      132,
      69,
      1018,
      663
    ],
    "outputWidth": 1018,
    "outputHeight": 663,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      160,
      180,
      110,
      180
    ],
    "border": [
      22,
      16,
      16,
      16
    ],
    "padding": [
      0,
      0,
      0,
      0
    ],
    "fill": false
  },
  "result-fail": {
    "id": "ui_layout_result_decor_fail",
    "path": "public/images/ui-layout/ui_layout_result_decor_fail.webp",
    "sourceId": "ui_result_decor_fail",
    "sourcePath": "public/images/ui/ui_result_decor_fail.webp",
    "sourceWidth": 1280,
    "sourceHeight": 800,
    "crop": [
      141,
      73,
      994,
      651
    ],
    "outputWidth": 994,
    "outputHeight": 651,
    "threshold": 0,
    "renderMode": "nine-slice",
    "slice": [
      150,
      150,
      115,
      150
    ],
    "border": [
      22,
      16,
      16,
      16
    ],
    "padding": [
      0,
      0,
      0,
      0
    ],
    "fill": false
  }
};
