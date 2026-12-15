/** Auto-synced from character-specs.json — edit JSON then run tools/voxel-pipeline/generate.mjs */
export const CHARACTER_SPECS = {
  "_meta": {
    "pipeline": "scarlet-voxel-chibi",
    "inspiredBy": "Douglath voxel-chibi-character (Apache-2.0 software patterns)",
    "licenseNote": "Specs and geometry are original Scarlet Oath assets. Tooling approach inspired by Douglath voxel-chibi skill (Apache-2.0 software); upstream character assets are NOT reused.",
    "version": 3
  },
  "lin": {
    "id": "lin",
    "label": "林川",
    "archetype": "swordsman",
    "scale": 1,
    "boss": false,
    "palette": {
      "skin": "#e8c4a0",
      "hair": "#1e2a38",
      "cloth": "#4fc3f7",
      "accent": "#1565c0",
      "boot": "#37474f",
      "iris": "#42a5f5",
      "trim": "#eceff1"
    },
    "parts": {
      "hair": "short",
      "armor": "medium",
      "cape": false,
      "hat": "bandana",
      "ears": null,
      "tail": null,
      "weaponHint": "blade"
    },
    "animClass": "biped_melee"
  },
  "kane": {
    "id": "kane",
    "label": "凯恩",
    "archetype": "bruiser",
    "scale": 1.08,
    "boss": false,
    "palette": {
      "skin": "#d7a07a",
      "hair": "#3e2723",
      "cloth": "#ff8a65",
      "accent": "#bf360c",
      "boot": "#4e342e",
      "iris": "#ff7043",
      "trim": "#ffcc80"
    },
    "parts": {
      "hair": "cropped",
      "armor": "heavy",
      "cape": false,
      "hat": "helm",
      "ears": null,
      "tail": null,
      "weaponHint": "hammer"
    },
    "animClass": "biped_melee"
  },
  "orin": {
    "id": "orin",
    "label": "奥林",
    "archetype": "mage",
    "scale": 0.98,
    "boss": false,
    "palette": {
      "skin": "#f0d2b8",
      "hair": "#7e57c2",
      "cloth": "#ce93d8",
      "accent": "#6a1b9a",
      "boot": "#4527a0",
      "iris": "#b39ddb",
      "trim": "#e1bee7"
    },
    "parts": {
      "hair": "long",
      "armor": "robe",
      "cape": true,
      "hat": "hood",
      "ears": null,
      "tail": null,
      "weaponHint": "staff"
    },
    "animClass": "biped_caster"
  },
  "priest": {
    "id": "priest",
    "label": "村庄牧师",
    "archetype": "npc",
    "scale": 0.96,
    "boss": false,
    "palette": {
      "skin": "#e0b896",
      "hair": "#efebe9",
      "cloth": "#81c784",
      "accent": "#2e7d32",
      "boot": "#5d4037",
      "iris": "#66bb6a",
      "trim": "#c8e6c9"
    },
    "parts": {
      "hair": "short",
      "armor": "robe",
      "cape": false,
      "hat": "hood",
      "ears": null,
      "tail": null,
      "weaponHint": null
    },
    "animClass": "biped_caster"
  },
  "mayor": {
    "id": "mayor",
    "label": "村长",
    "archetype": "npc",
    "scale": 1,
    "boss": false,
    "palette": {
      "skin": "#d4a574",
      "hair": "#5d4037",
      "cloth": "#6d4c41",
      "accent": "#c9a45c",
      "boot": "#3e2723",
      "iris": "#8d6e63",
      "trim": "#ffe082"
    },
    "parts": {
      "hair": "cropped",
      "armor": "medium",
      "cape": false,
      "hat": "bandana",
      "ears": null,
      "tail": null,
      "weaponHint": null
    },
    "animClass": "biped_melee"
  },
  "forge": {
    "id": "forge",
    "label": "铁匠",
    "archetype": "npc",
    "scale": 1.05,
    "boss": false,
    "palette": {
      "skin": "#c49a6c",
      "hair": "#212121",
      "cloth": "#ff7043",
      "accent": "#bf360c",
      "boot": "#4e342e",
      "iris": "#ff8a65",
      "trim": "#90a4ae"
    },
    "parts": {
      "hair": "cropped",
      "armor": "heavy",
      "cape": false,
      "hat": "helm",
      "ears": null,
      "tail": null,
      "weaponHint": "hammer"
    },
    "animClass": "biped_melee"
  },
  "shop": {
    "id": "shop",
    "label": "补给商",
    "archetype": "npc",
    "scale": 0.98,
    "boss": false,
    "palette": {
      "skin": "#e8c4a0",
      "hair": "#795548",
      "cloth": "#26a69a",
      "accent": "#00897b",
      "boot": "#455a64",
      "iris": "#4db6ac",
      "trim": "#b2dfdb"
    },
    "parts": {
      "hair": "short",
      "armor": "medium",
      "cape": false,
      "hat": "bandana",
      "ears": null,
      "tail": null,
      "weaponHint": null
    },
    "animClass": "biped_melee"
  },
  "wolf": {
    "id": "wolf",
    "label": "狼",
    "archetype": "beast",
    "scale": 0.85,
    "boss": false,
    "palette": {
      "skin": "#8d6e63",
      "hair": "#5d4037",
      "cloth": "#6d4c41",
      "accent": "#3e2723",
      "boot": "#4e342e",
      "iris": "#ffcc80",
      "trim": "#a1887f"
    },
    "parts": {
      "hair": "mane",
      "armor": "unarmored",
      "cape": false,
      "hat": null,
      "ears": "wolf",
      "tail": "wolf",
      "weaponHint": null
    },
    "animClass": "quadruped"
  },
  "gnoll": {
    "id": "gnoll",
    "label": "豺狼人",
    "archetype": "humanoid",
    "scale": 1.02,
    "boss": false,
    "palette": {
      "skin": "#a1887f",
      "hair": "#5d4037",
      "cloth": "#8d6e63",
      "accent": "#bf360c",
      "boot": "#3e2723",
      "iris": "#ffab91",
      "trim": "#bcaaa4"
    },
    "parts": {
      "hair": "cropped",
      "armor": "medium",
      "cape": false,
      "hat": null,
      "ears": "wolf",
      "tail": "short",
      "weaponHint": "club"
    },
    "animClass": "biped_melee"
  },
  "ogre": {
    "id": "ogre",
    "label": "食人魔",
    "archetype": "brute",
    "scale": 1.22,
    "boss": false,
    "palette": {
      "skin": "#9ccc65",
      "hair": "#33691e",
      "cloth": "#558b2f",
      "accent": "#827717",
      "boot": "#33691e",
      "iris": "#c0ca33",
      "trim": "#dcedc8"
    },
    "parts": {
      "hair": "cropped",
      "armor": "heavy",
      "cape": false,
      "hat": null,
      "ears": null,
      "tail": null,
      "weaponHint": "club"
    },
    "animClass": "biped_melee"
  },
  "boss1": {
    "id": "boss1",
    "label": "血色头目",
    "archetype": "boss",
    "scale": 1.35,
    "boss": true,
    "palette": {
      "skin": "#c62828",
      "hair": "#212121",
      "cloth": "#b71c1c",
      "accent": "#ff1744",
      "boot": "#3e2723",
      "iris": "#ff5252",
      "trim": "#ff8a80"
    },
    "parts": {
      "hair": "spiky",
      "armor": "heavy",
      "cape": true,
      "hat": "helm",
      "ears": null,
      "tail": null,
      "weaponHint": "blade"
    },
    "animClass": "biped_melee"
  },
  "boss2": {
    "id": "boss2",
    "label": "峡谷领主",
    "archetype": "boss",
    "scale": 1.4,
    "boss": true,
    "palette": {
      "skin": "#6d4c41",
      "hair": "#1a237e",
      "cloth": "#4527a0",
      "accent": "#ff6f00",
      "boot": "#212121",
      "iris": "#ffab40",
      "trim": "#ffcc80"
    },
    "parts": {
      "hair": "long",
      "armor": "heavy",
      "cape": true,
      "hat": "crown",
      "ears": null,
      "tail": null,
      "weaponHint": "staff"
    },
    "animClass": "biped_melee"
  },
  "isle_boss": {
    "id": "isle_boss",
    "label": "孤岛守卫",
    "archetype": "boss",
    "scale": 1.28,
    "boss": true,
    "palette": {
      "skin": "#78909c",
      "hair": "#263238",
      "cloth": "#455a64",
      "accent": "#00acc1",
      "boot": "#212121",
      "iris": "#4dd0e1",
      "trim": "#b0bec5"
    },
    "parts": {
      "hair": "cropped",
      "armor": "heavy",
      "cape": false,
      "hat": "helm",
      "ears": null,
      "tail": null,
      "weaponHint": "blade"
    },
    "animClass": "biped_melee"
  },
  "vis_melee": {
    "id": "vis_melee",
    "label": "测·战士",
    "archetype": "swordsman",
    "animClass": "biped_melee",
    "scale": 1.05,
    "boss": false,
    "palette": {
      "skin": "#e8c4a0",
      "hair": "#263238",
      "cloth": "#42a5f5",
      "accent": "#1565c0",
      "boot": "#37474f",
      "iris": "#90caf9",
      "trim": "#eceff1"
    },
    "parts": {
      "hair": "short",
      "armor": "medium",
      "cape": false,
      "hat": "bandana",
      "ears": null,
      "tail": null,
      "weaponHint": "blade"
    }
  },
  "vis_caster": {
    "id": "vis_caster",
    "label": "测·法师",
    "archetype": "mage",
    "animClass": "biped_caster",
    "scale": 1,
    "boss": false,
    "palette": {
      "skin": "#f0d2b8",
      "hair": "#7e57c2",
      "cloth": "#ab47bc",
      "accent": "#6a1b9a",
      "boot": "#4527a0",
      "iris": "#ce93d8",
      "trim": "#e1bee7"
    },
    "parts": {
      "hair": "long",
      "armor": "robe",
      "cape": true,
      "hat": "hood",
      "ears": null,
      "tail": null,
      "weaponHint": "staff"
    }
  },
  "vis_quad": {
    "id": "vis_quad",
    "label": "测·多足",
    "archetype": "beast",
    "animClass": "quadruped",
    "scale": 0.95,
    "boss": false,
    "palette": {
      "skin": "#a1887f",
      "hair": "#5d4037",
      "cloth": "#6d4c41",
      "accent": "#3e2723",
      "boot": "#4e342e",
      "iris": "#ffe082",
      "trim": "#bcaaa4"
    },
    "parts": {
      "hair": "mane",
      "armor": "unarmored",
      "cape": false,
      "hat": null,
      "ears": "wolf",
      "tail": "wolf",
      "weaponHint": null
    }
  },
  "vis_soft": {
    "id": "vis_soft",
    "label": "测·软体",
    "archetype": "softbody",
    "animClass": "softbody",
    "scale": 1.05,
    "boss": false,
    "palette": {
      "skin": "#e8f5e9",
      "hair": "#81c784",
      "cloth": "#66bb6a",
      "accent": "#43a047",
      "boot": "#2e7d32",
      "iris": "#a5d6a7",
      "trim": "#c8e6c9"
    },
    "parts": {
      "hair": "short",
      "armor": "unarmored",
      "cape": false,
      "hat": null,
      "ears": null,
      "tail": null,
      "weaponHint": null
    }
  },
  "vis_wolf_melee": {
    "id": "vis_wolf_melee",
    "label": "测·狼骑近战",
    "archetype": "mounted_melee",
    "animClass": "mounted_melee",
    "scale": 1.05,
    "boss": false,
    "palette": {
      "skin": "#e0b090",
      "hair": "#1a237e",
      "cloth": "#c62828",
      "accent": "#b71c1c",
      "boot": "#3e2723",
      "iris": "#90caf9",
      "trim": "#ffcdd2",
      "mountSkin": "#8d6e63",
      "mountHair": "#4e342e",
      "mountCloth": "#6d4c41",
      "mountIris": "#ffe082"
    },
    "parts": {
      "hair": "short",
      "armor": "medium",
      "cape": false,
      "hat": "bandana",
      "ears": null,
      "tail": null,
      "weaponHint": "blade",
      "mount": "wolf"
    }
  },
  "vis_wolf_caster": {
    "id": "vis_wolf_caster",
    "label": "测·狼骑法师",
    "archetype": "mounted_caster",
    "animClass": "mounted_caster",
    "scale": 1.05,
    "boss": false,
    "palette": {
      "skin": "#f0d2b8",
      "hair": "#7e57c2",
      "cloth": "#7e57c2",
      "accent": "#4527a0",
      "boot": "#311b92",
      "iris": "#ce93d8",
      "trim": "#e1bee7",
      "mountSkin": "#78909c",
      "mountHair": "#37474f",
      "mountCloth": "#546e7a",
      "mountIris": "#80deea"
    },
    "parts": {
      "hair": "long",
      "armor": "robe",
      "cape": true,
      "hat": "hood",
      "ears": null,
      "tail": null,
      "weaponHint": "staff",
      "mount": "wolf"
    }
  }
};
export default CHARACTER_SPECS;
