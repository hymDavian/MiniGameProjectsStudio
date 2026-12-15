/** 物编快照：file:// 可直接打开；保存时会一并覆盖 */
window.SCARLET_DB = {
  "meta": {
    "dataVersion": 1,
    "tickRate": 20,
    "title": "猩红之约"
  },
  "units": {
    "lin": {
      "id": "lin",
      "name": "林川",
      "kind": "hero",
      "role": "agi",
      "color": "#4fc3f7",
      "category": "hero",
      "maxHp": 172,
      "maxMana": 100,
      "atk": 11,
      "def": 4,
      "asp": 22,
      "str": 6,
      "agi": 12,
      "int": 5,
      "armor": "medium",
      "skills": [
        "slash",
        "dance",
        "riposte",
        "moon"
      ],
      "passives": []
    },
    "kane": {
      "id": "kane",
      "name": "凯恩",
      "kind": "hero",
      "role": "str",
      "color": "#ff8a65",
      "category": "hero",
      "maxHp": 218,
      "maxMana": 80,
      "atk": 12,
      "def": 8,
      "asp": 16,
      "str": 13,
      "agi": 6,
      "int": 4,
      "armor": "heavy",
      "skills": [
        "quake",
        "rally",
        "slam",
        "avatar"
      ],
      "passives": []
    },
    "orin": {
      "id": "orin",
      "name": "奥林",
      "kind": "hero",
      "role": "int",
      "color": "#ce93d8",
      "category": "hero",
      "maxHp": 125,
      "maxMana": 160,
      "atk": 8,
      "def": 3,
      "asp": 18,
      "str": 3,
      "agi": 5,
      "int": 14,
      "armor": "unarmored",
      "skills": [
        "rain",
        "frost",
        "bolt",
        "barrier"
      ],
      "passives": []
    },
    "wolf": {
      "id": "wolf",
      "name": "狼",
      "kind": "enemy",
      "category": "enemy",
      "role": "none",
      "maxHp": 46,
      "atk": 7,
      "def": 0,
      "asp": 20,
      "armor": "unarmored",
      "gold": 12,
      "xp": 16,
      "tier": 1,
      "boss": false
    },
    "gnoll": {
      "id": "gnoll",
      "name": "豺狼人",
      "kind": "enemy",
      "category": "enemy",
      "role": "none",
      "maxHp": 64,
      "atk": 9,
      "def": 1,
      "asp": 20,
      "armor": "medium",
      "gold": 16,
      "xp": 22,
      "tier": 2,
      "boss": false
    },
    "ogre": {
      "id": "ogre",
      "name": "食人魔",
      "kind": "enemy",
      "category": "enemy",
      "role": "none",
      "maxHp": 82,
      "atk": 11,
      "def": 2,
      "asp": 20,
      "armor": "heavy",
      "gold": 20,
      "xp": 28,
      "tier": 3,
      "boss": false
    },
    "boss1": {
      "id": "boss1",
      "name": "血色头目",
      "kind": "enemy",
      "category": "boss",
      "role": "none",
      "maxHp": 180,
      "atk": 14,
      "def": 4,
      "asp": 18,
      "armor": "heavy",
      "gold": 40,
      "xp": 60,
      "tier": 2,
      "boss": true
    },
    "boss2": {
      "id": "boss2",
      "name": "峡谷领主",
      "kind": "enemy",
      "category": "boss",
      "role": "none",
      "maxHp": 220,
      "atk": 14,
      "def": 4,
      "asp": 18,
      "armor": "heavy",
      "gold": 40,
      "xp": 60,
      "tier": 3,
      "boss": true
    }
  },
  "enemies": {
    "forms": {
      "normal": {
        "hp": {
          "base": 28,
          "perTier": 18
        },
        "atk": {
          "base": 5,
          "perTier": 2
        },
        "def": {
          "dec": 1
        },
        "asp": 20,
        "gold": {
          "base": 8,
          "perTier": 4
        },
        "armorByTier": {
          "1": "unarmored",
          "2": "medium",
          "3": "heavy"
        },
        "armorFallback": "heavy",
        "aggro": 8
      },
      "boss": {
        "hp": {
          "base": 140,
          "perTier": 40
        },
        "atk": {
          "base": 14,
          "perTier": 0
        },
        "def": {
          "base": 4
        },
        "asp": 18,
        "gold": {
          "base": 40,
          "perTier": 0
        },
        "armor": "heavy",
        "aggro": 8
      }
    },
    "names": {
      "tier": {
        "1": "狼",
        "2": "豺狼人",
        "3": "食人魔"
      },
      "tierFallback": "食人魔",
      "boss": "血色头目",
      "bossById": {
        "boss2": "峡谷领主"
      }
    },
    "campKinds": {
      "pack": {
        "name": "兽群",
        "names": [
          "游荡狼",
          "游荡豺狼",
          "游荡兽"
        ],
        "count": 2,
        "hpMul": 1.1,
        "atkMul": 1.15,
        "leash": 5.5,
        "aggro": 7.2,
        "goldBase": 8,
        "goldElite": 14,
        "goldPerTier": 3,
        "eliteHpMul": null,
        "eliteAtkMul": null,
        "eliteAffix": null,
        "firstAffix": null
      },
      "cult": {
        "name": "邪教",
        "names": [
          "邪教徒",
          "血契侍僧",
          "锈蚀祭徒卫"
        ],
        "count": 3,
        "hpMul": 1.25,
        "atkMul": 1.15,
        "leash": 3.2,
        "aggro": 7.2,
        "goldBase": 8,
        "goldElite": 14,
        "goldPerTier": 3,
        "eliteHpMul": null,
        "eliteAtkMul": null,
        "eliteAffix": null,
        "firstAffix": "flame"
      },
      "elite": {
        "name": "精英巡队",
        "names": [
          "精英巡卫",
          "猩红巡队",
          "名怪哨卫"
        ],
        "count": 3,
        "hpMul": 1.1,
        "atkMul": 1.15,
        "leash": 3.2,
        "aggro": 9.5,
        "goldBase": 8,
        "goldElite": 14,
        "goldPerTier": 3,
        "eliteHpMul": 1.55,
        "eliteAtkMul": 1.35,
        "eliteAffix": [
          "haste",
          "stone"
        ],
        "firstAffix": null
      }
    },
    "campAffixes": {
      "haste": {
        "label": "迅",
        "aspMul": 1.25,
        "suffix": "·迅"
      },
      "stone": {
        "label": "岩",
        "defAdd": 3,
        "suffix": "·岩"
      },
      "flame": {
        "label": "焰",
        "dmgKind": "magic",
        "atkMul": 1.1,
        "suffix": "·焰"
      }
    }
  },
  "items": {
    "rusty_sword": {
      "id": "rusty_sword",
      "name": "锈蚀长剑",
      "slot": "weapon",
      "category": "equip",
      "statMods": {
        "atk": 6
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "steel_sword": {
      "id": "steel_sword",
      "name": "精钢长剑",
      "slot": "weapon",
      "category": "equip",
      "statMods": {
        "atk": 14
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "wood_shield": {
      "id": "wood_shield",
      "name": "旧木盾",
      "slot": "shield",
      "category": "equip",
      "statMods": {
        "def": 4
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "magic_shield": {
      "id": "magic_shield",
      "name": "魔法护盾",
      "slot": "shield",
      "category": "equip",
      "statMods": {
        "def": 10,
        "magicDef": 6
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "cloth_boots": {
      "id": "cloth_boots",
      "name": "布靴",
      "slot": "boots",
      "category": "equip",
      "statMods": {
        "spd": 0.02
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "wind_boots": {
      "id": "wind_boots",
      "name": "疾风靴",
      "slot": "boots",
      "category": "equip",
      "statMods": {
        "def": 1,
        "spd": 0.05
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "leather": {
      "id": "leather",
      "name": "皮甲",
      "slot": "armor",
      "category": "equip",
      "statMods": {
        "def": 5,
        "armor": "medium"
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "iron_armor": {
      "id": "iron_armor",
      "name": "铁甲",
      "slot": "armor",
      "category": "equip",
      "statMods": {
        "def": 12,
        "spd": -0.01,
        "armor": "heavy"
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "courage_ring": {
      "id": "courage_ring",
      "name": "勇气戒指",
      "slot": "ring",
      "category": "equip",
      "statMods": {
        "atk": 3,
        "def": 2
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "blood_badge": {
      "id": "blood_badge",
      "name": "血誓徽章",
      "slot": "relic",
      "category": "equip",
      "statMods": {
        "atk": 5,
        "def": 5,
        "spd": 0.01
      },
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "iron_ore": {
      "id": "iron_ore",
      "name": "铁矿",
      "slot": null,
      "category": "mat",
      "mat": true,
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "mystic_gem": {
      "id": "mystic_gem",
      "name": "神秘宝石",
      "slot": null,
      "category": "mat",
      "mat": true,
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "speed_rune": {
      "id": "speed_rune",
      "name": "神速符",
      "slot": null,
      "category": "mat",
      "mat": true,
      "onUseAbility": null,
      "passiveAbilities": []
    },
    "potion": {
      "id": "potion",
      "name": "治疗药水",
      "slot": null,
      "category": "consumable",
      "consumable": true,
      "onUseAbility": "item_heal_80",
      "passiveAbilities": [],
      "sellPrice": 8,
      "goldCost": 25
    },
    "haste_potion": {
      "id": "haste_potion",
      "name": "疾行药剂",
      "slot": null,
      "category": "consumable",
      "consumable": true,
      "onUseAbility": "item_haste",
      "passiveAbilities": [],
      "sellPrice": 8,
      "goldCost": 30
    },
    "ward_potion": {
      "id": "ward_potion",
      "name": "护体药剂",
      "slot": null,
      "category": "consumable",
      "consumable": true,
      "onUseAbility": "item_ward",
      "passiveAbilities": [],
      "sellPrice": 8,
      "goldCost": 30
    },
    "str_book": {
      "id": "str_book",
      "name": "力量之书",
      "slot": null,
      "category": "consumable",
      "consumable": true,
      "onUseAbility": "item_str_book",
      "passiveAbilities": [],
      "sellPrice": 8,
      "goldCost": 60
    },
    "agi_book": {
      "id": "agi_book",
      "name": "敏捷之书",
      "slot": null,
      "category": "consumable",
      "consumable": true,
      "onUseAbility": "item_agi_book",
      "passiveAbilities": [],
      "sellPrice": 8,
      "goldCost": 60
    },
    "int_book": {
      "id": "int_book",
      "name": "智力之书",
      "slot": null,
      "category": "consumable",
      "consumable": true,
      "onUseAbility": "item_int_book",
      "passiveAbilities": [],
      "sellPrice": 8,
      "goldCost": 60
    },
    "camp_torch": {
      "id": "camp_torch",
      "name": "营地火把",
      "slot": null,
      "category": "consumable",
      "consumable": true,
      "infinite": true,
      "onUseAbility": "item_torch_wave",
      "passiveAbilities": []
    }
  },
  "abilities": {
    "slash": {
      "id": "slash",
      "name": "斩空波",
      "kind": "active",
      "category": "hero/agi",
      "mana": 18,
      "cd": 90,
      "ult": false,
      "cast": {
        "target": "point",
        "shape": "line",
        "range": 3.2,
        "width": 0.9,
        "affects": "enemy"
      },
      "effects": [
        {
          "type": "damage",
          "amount": 28,
          "school": "phys",
          "scaleStat": "int",
          "scaleFactor": 0.4,
          "vfx": "slash_line"
        }
      ]
    },
    "dance": {
      "id": "dance",
      "name": "音速剑",
      "kind": "active",
      "category": "hero/agi",
      "mana": 22,
      "cd": 160,
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "applyBuff",
          "buffId": "buff_dance",
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 开启音速剑",
          "scope": "once"
        }
      ]
    },
    "riposte": {
      "id": "riposte",
      "name": "剑反击",
      "kind": "active",
      "category": "hero/agi",
      "mana": 16,
      "cd": 140,
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "applyBuff",
          "buffId": "buff_guard",
          "duration": 80,
          "defOverride": 8,
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 开启剑反击",
          "scope": "once"
        }
      ]
    },
    "moon": {
      "id": "moon",
      "name": "衔月斩",
      "kind": "active",
      "category": "hero/agi",
      "mana": 40,
      "cd": 220,
      "ult": true,
      "cast": {
        "target": "point",
        "shape": "line",
        "range": 4.2,
        "width": 1.1,
        "affects": "enemy"
      },
      "effects": [
        {
          "type": "damage",
          "amount": 70,
          "school": "pierce",
          "scaleStat": "int",
          "scaleFactor": 0.4,
          "vfx": "moon_line"
        }
      ]
    },
    "quake": {
      "id": "quake",
      "name": "重锤震地",
      "kind": "active",
      "category": "hero/str",
      "mana": 20,
      "cd": 110,
      "cast": {
        "target": "self",
        "shape": "circle",
        "radius": 2.4,
        "affects": "enemy"
      },
      "effects": [
        {
          "type": "damage",
          "amount": 22,
          "school": "phys",
          "scaleStat": "int",
          "scaleFactor": 0.4
        },
        {
          "type": "stun",
          "duration": 30
        }
      ]
    },
    "rally": {
      "id": "rally",
      "name": "鼓舞",
      "kind": "active",
      "category": "hero/str",
      "mana": 16,
      "cd": 140,
      "cast": {
        "target": "self",
        "shape": "ally_circle",
        "radius": 4,
        "affects": "ally"
      },
      "effects": [
        {
          "type": "applyBuff",
          "buffId": "buff_rally",
          "scaleWithLevel": true
        },
        {
          "type": "log",
          "text": "{caster} 鼓舞全队",
          "scope": "once"
        }
      ]
    },
    "slam": {
      "id": "slam",
      "name": "裂地击",
      "kind": "active",
      "category": "hero/str",
      "mana": 18,
      "cd": 100,
      "cast": {
        "target": "self",
        "shape": "circle",
        "radius": 1.8,
        "affects": "enemy"
      },
      "effects": [
        {
          "type": "damage",
          "amount": 26,
          "school": "phys",
          "scaleStat": "int",
          "scaleFactor": 0.4
        },
        {
          "type": "stun",
          "duration": 20
        }
      ]
    },
    "avatar": {
      "id": "avatar",
      "name": "天神下凡",
      "kind": "active",
      "category": "hero/str",
      "mana": 45,
      "cd": 240,
      "ult": true,
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "applyBuff",
          "buffId": "buff_avatar",
          "scaleWithLevel": true,
          "scope": "once"
        },
        {
          "type": "heal",
          "amount": 50,
          "scaleWithLevel": true,
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 天神下凡",
          "scope": "once"
        }
      ]
    },
    "rain": {
      "id": "rain",
      "name": "火焰雨",
      "kind": "active",
      "category": "hero/int",
      "mana": 26,
      "cd": 120,
      "cast": {
        "target": "self",
        "shape": "circle",
        "radius": 2.2,
        "affects": "enemy"
      },
      "effects": [
        {
          "type": "damage",
          "amount": 34,
          "school": "magic",
          "scaleStat": "int",
          "scaleFactor": 0.4
        }
      ]
    },
    "frost": {
      "id": "frost",
      "name": "霜环",
      "kind": "active",
      "category": "hero/int",
      "mana": 18,
      "cd": 100,
      "cast": {
        "target": "self",
        "shape": "circle",
        "radius": 2.6,
        "affects": "enemy"
      },
      "effects": [
        {
          "type": "damage",
          "amount": 16,
          "school": "magic",
          "scaleStat": "int",
          "scaleFactor": 0.4
        },
        {
          "type": "slow",
          "mul": 0.45,
          "duration": 60
        }
      ]
    },
    "bolt": {
      "id": "bolt",
      "name": "奥术弹",
      "kind": "active",
      "category": "hero/int",
      "mana": 14,
      "cd": 70,
      "cast": {
        "target": "point",
        "shape": "line",
        "range": 4,
        "width": 0.6,
        "affects": "enemy"
      },
      "effects": [
        {
          "type": "damage",
          "amount": 24,
          "school": "magic",
          "scaleStat": "int",
          "scaleFactor": 0.4
        }
      ]
    },
    "barrier": {
      "id": "barrier",
      "name": "法力盾",
      "kind": "active",
      "category": "hero/int",
      "mana": 30,
      "cd": 180,
      "ult": true,
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "applyBuff",
          "buffId": "buff_barrier",
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 开启法力盾",
          "scope": "once"
        }
      ]
    },
    "item_heal_80": {
      "id": "item_heal_80",
      "name": "药水治疗",
      "kind": "item",
      "category": "item",
      "mana": 0,
      "cd": 0,
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "heal",
          "amount": 80,
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 恢复生命",
          "scope": "once"
        }
      ]
    },
    "item_haste": {
      "id": "item_haste",
      "name": "疾行药剂效果",
      "kind": "item",
      "category": "item",
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "applyBuff",
          "buffId": "buff_haste",
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 获得疾行",
          "scope": "once"
        }
      ]
    },
    "item_ward": {
      "id": "item_ward",
      "name": "护体药剂效果",
      "kind": "item",
      "category": "item",
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "applyBuff",
          "buffId": "buff_ward",
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 获得护体",
          "scope": "once"
        }
      ]
    },
    "item_str_book": {
      "id": "item_str_book",
      "name": "力量之书效果",
      "kind": "item",
      "category": "item",
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "permStat",
          "str": 2,
          "atk": 1,
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 力量提升",
          "scope": "once"
        }
      ]
    },
    "item_agi_book": {
      "id": "item_agi_book",
      "name": "敏捷之书效果",
      "kind": "item",
      "category": "item",
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "permStat",
          "agi": 2,
          "asp": 1,
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 敏捷提升",
          "scope": "once"
        }
      ]
    },
    "item_int_book": {
      "id": "item_int_book",
      "name": "智力之书效果",
      "kind": "item",
      "category": "item",
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "permStat",
          "int": 2,
          "maxMana": 10,
          "fillMana": true,
          "scope": "once"
        },
        {
          "type": "log",
          "text": "{caster} 智力提升",
          "scope": "once"
        }
      ]
    },
    "item_torch_wave": {
      "id": "item_torch_wave",
      "name": "举起火把",
      "kind": "item",
      "category": "item",
      "cast": {
        "target": "self",
        "shape": "none"
      },
      "effects": [
        {
          "type": "log",
          "text": "{caster} 举起 营地火把",
          "scope": "once"
        }
      ]
    },
    "pass_stat": {
      "id": "pass_stat",
      "name": "装备属性被动",
      "kind": "passive",
      "category": "passive",
      "effects": []
    }
  },
  "buffs": {
    "buff_dance": {
      "id": "buff_dance",
      "name": "音速剑",
      "duration": 80,
      "stack": "refresh",
      "mods": {
        "aspMul": 2
      },
      "hostile": false
    },
    "buff_rally": {
      "id": "buff_rally",
      "name": "鼓舞",
      "duration": 100,
      "stack": "refresh",
      "mods": {
        "atk": 8
      },
      "hostile": false
    },
    "buff_guard": {
      "id": "buff_guard",
      "name": "防御姿态",
      "duration": 80,
      "stack": "refresh",
      "mods": {
        "def": 8
      },
      "hostile": false
    },
    "buff_avatar": {
      "id": "buff_avatar",
      "name": "天神下凡",
      "duration": 140,
      "stack": "refresh",
      "mods": {
        "atk": 14
      },
      "hostile": false
    },
    "buff_barrier": {
      "id": "buff_barrier",
      "name": "法力盾",
      "duration": 100,
      "stack": "refresh",
      "mods": {
        "def": 10
      },
      "hostile": false
    },
    "buff_haste": {
      "id": "buff_haste",
      "name": "疾行",
      "duration": 160,
      "stack": "refresh",
      "mods": {
        "spd": 0.08
      },
      "hostile": false
    },
    "buff_ward": {
      "id": "buff_ward",
      "name": "护体",
      "duration": 160,
      "stack": "refresh",
      "mods": {
        "def": 8
      },
      "hostile": false
    },
    "buff_frost": {
      "id": "buff_frost",
      "name": "霜缓",
      "duration": 60,
      "stack": "refresh",
      "mods": {},
      "hostile": true
    },
    "buff_revive_fatigue": {
      "id": "buff_revive_fatigue",
      "name": "残破",
      "duration": 600,
      "stack": "refresh",
      "mods": {
        "def": -4,
        "spd": -0.04
      },
      "hostile": true
    }
  },
  "affixes": {
    "atk_flat": {
      "id": "atk_flat",
      "name": "锋利",
      "group": "offense",
      "slots": [
        "weapon",
        "ring",
        "relic"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 2,
          "max": 4
        },
        {
          "t": 2,
          "min": 4,
          "max": 7
        },
        {
          "t": 3,
          "min": 7,
          "max": 11
        },
        {
          "t": 4,
          "min": 10,
          "max": 15
        }
      ],
      "stat": "atk",
      "display": "+{v} 攻击"
    },
    "def_flat": {
      "id": "def_flat",
      "name": "坚韧",
      "group": "defense",
      "slots": [
        "shield",
        "armor",
        "boots"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 2,
          "max": 3
        },
        {
          "t": 2,
          "min": 3,
          "max": 5
        },
        {
          "t": 3,
          "min": 5,
          "max": 8
        },
        {
          "t": 4,
          "min": 7,
          "max": 11
        }
      ],
      "stat": "def",
      "display": "+{v} 防御"
    },
    "spd_flat": {
      "id": "spd_flat",
      "name": "轻盈",
      "group": "mobility",
      "slots": [
        "boots",
        "ring"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 0.02,
          "max": 0.03
        },
        {
          "t": 2,
          "min": 0.03,
          "max": 0.05
        },
        {
          "t": 3,
          "min": 0.05,
          "max": 0.07
        }
      ],
      "stat": "spd",
      "display": "+{pct} 移速"
    },
    "magic_def": {
      "id": "magic_def",
      "name": "抗魔",
      "group": "defense",
      "slots": [
        "shield",
        "armor",
        "relic"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 2,
          "max": 4
        },
        {
          "t": 2,
          "min": 4,
          "max": 7
        },
        {
          "t": 3,
          "min": 6,
          "max": 10
        }
      ],
      "stat": "magicDef",
      "display": "+{v} 魔抗"
    },
    "elite_dmg": {
      "id": "elite_dmg",
      "name": "猎魔",
      "group": "tactical",
      "slots": [
        "weapon",
        "ring",
        "relic"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 0.06,
          "max": 0.1
        },
        {
          "t": 2,
          "min": 0.1,
          "max": 0.16
        },
        {
          "t": 3,
          "min": 0.15,
          "max": 0.22
        }
      ],
      "stat": "eliteMul",
      "display": "+{pct} 对精英伤害"
    },
    "hp_flat": {
      "id": "hp_flat",
      "name": "体魄",
      "group": "defense",
      "slots": [
        "armor",
        "shield",
        "boots",
        "ring"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 8,
          "max": 14
        },
        {
          "t": 2,
          "min": 14,
          "max": 24
        },
        {
          "t": 3,
          "min": 24,
          "max": 38
        },
        {
          "t": 4,
          "min": 36,
          "max": 56
        }
      ],
      "stat": "hp",
      "display": "+{v} 生命"
    },
    "hp_heavy": {
      "id": "hp_heavy",
      "name": "不摧",
      "group": "defense",
      "slots": [
        "armor",
        "shield"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 14,
          "max": 22
        },
        {
          "t": 2,
          "min": 22,
          "max": 36
        },
        {
          "t": 3,
          "min": 36,
          "max": 54
        }
      ],
      "stat": "hp",
      "display": "+{v} 生命"
    },
    "crit_rate": {
      "id": "crit_rate",
      "name": "锐眼",
      "group": "offense",
      "slots": [
        "weapon",
        "ring",
        "relic"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 0.03,
          "max": 0.05
        },
        {
          "t": 2,
          "min": 0.05,
          "max": 0.08
        },
        {
          "t": 3,
          "min": 0.08,
          "max": 0.12
        }
      ],
      "stat": "crit",
      "display": "+{pct} 暴击率"
    },
    "crit_dmg": {
      "id": "crit_dmg",
      "name": "破心",
      "group": "offense",
      "slots": [
        "weapon",
        "relic"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 0.1,
          "max": 0.18
        },
        {
          "t": 2,
          "min": 0.18,
          "max": 0.3
        },
        {
          "t": 3,
          "min": 0.3,
          "max": 0.45
        }
      ],
      "stat": "critMul",
      "display": "+{pct} 暴击伤害"
    },
    "lifesteal": {
      "id": "lifesteal",
      "name": "汲血",
      "group": "tactical",
      "slots": [
        "weapon",
        "ring"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 0.02,
          "max": 0.04
        },
        {
          "t": 2,
          "min": 0.04,
          "max": 0.07
        },
        {
          "t": 3,
          "min": 0.07,
          "max": 0.1
        }
      ],
      "stat": "lifesteal",
      "display": "+{pct} 生命偷取"
    },
    "atk_relic": {
      "id": "atk_relic",
      "name": "血誓",
      "group": "offense",
      "slots": [
        "relic",
        "weapon"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 3,
          "max": 6
        },
        {
          "t": 2,
          "min": 6,
          "max": 10
        },
        {
          "t": 3,
          "min": 10,
          "max": 16
        }
      ],
      "stat": "atk",
      "display": "+{v} 攻击"
    },
    "def_armor": {
      "id": "def_armor",
      "name": "壁垒",
      "group": "defense",
      "slots": [
        "armor",
        "shield"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 3,
          "max": 5
        },
        {
          "t": 2,
          "min": 5,
          "max": 8
        },
        {
          "t": 3,
          "min": 8,
          "max": 13
        }
      ],
      "stat": "def",
      "display": "+{v} 防御"
    },
    "spd_boots": {
      "id": "spd_boots",
      "name": "疾行",
      "group": "mobility",
      "slots": [
        "boots"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 0.03,
          "max": 0.05
        },
        {
          "t": 2,
          "min": 0.05,
          "max": 0.08
        },
        {
          "t": 3,
          "min": 0.08,
          "max": 0.11
        }
      ],
      "stat": "spd",
      "display": "+{pct} 移速"
    },
    "magic_def_relic": {
      "id": "magic_def_relic",
      "name": "镇魂",
      "group": "defense",
      "slots": [
        "relic",
        "shield"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 3,
          "max": 5
        },
        {
          "t": 2,
          "min": 5,
          "max": 9
        },
        {
          "t": 3,
          "min": 9,
          "max": 14
        }
      ],
      "stat": "magicDef",
      "display": "+{v} 魔抗"
    },
    "elite_dmg_ring": {
      "id": "elite_dmg_ring",
      "name": "斩将",
      "group": "tactical",
      "slots": [
        "ring",
        "weapon"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 0.08,
          "max": 0.12
        },
        {
          "t": 2,
          "min": 0.12,
          "max": 0.18
        },
        {
          "t": 3,
          "min": 0.18,
          "max": 0.26
        }
      ],
      "stat": "eliteMul",
      "display": "+{pct} 对精英伤害"
    },
    "hp_ring": {
      "id": "hp_ring",
      "name": "护心",
      "group": "defense",
      "slots": [
        "ring",
        "boots"
      ],
      "tiers": [
        {
          "t": 1,
          "min": 6,
          "max": 10
        },
        {
          "t": 2,
          "min": 10,
          "max": 18
        },
        {
          "t": 3,
          "min": 18,
          "max": 28
        }
      ],
      "stat": "hp",
      "display": "+{v} 生命"
    }
  },
  "achievements": {
    "badges": {
      "badge_ch1": {
        "id": "badge_ch1",
        "title": "暮村火种",
        "glyph": "Ⅰ",
        "tint": "#c9a45a"
      },
      "badge_ch2": {
        "id": "badge_ch2",
        "title": "断桥夜灯",
        "glyph": "Ⅱ",
        "tint": "#88aacc"
      },
      "badge_ch3": {
        "id": "badge_ch3",
        "title": "锈脉齿轮",
        "glyph": "Ⅲ",
        "tint": "#c48a5a"
      },
      "badge_ch4": {
        "id": "badge_ch4",
        "title": "祭坛血印",
        "glyph": "Ⅳ",
        "tint": "#c06070"
      },
      "badge_all_normal": {
        "id": "badge_all_normal",
        "title": "初息全通",
        "glyph": "◎",
        "tint": "#e7c27a"
      },
      "badge_all_nightmare": {
        "id": "badge_all_nightmare",
        "title": "噩梦全通",
        "glyph": "☾",
        "tint": "#9aa8d4"
      },
      "badge_hell4": {
        "id": "badge_hell4",
        "title": "地狱终契",
        "glyph": "☠",
        "tint": "#a04040"
      },
      "badge_chal1": {
        "id": "badge_chal1",
        "title": "回响猎手",
        "glyph": "⚔",
        "tint": "#ffab91"
      },
      "badge_chal2": {
        "id": "badge_chal2",
        "title": "雾渊行者",
        "glyph": "☁",
        "tint": "#90a4ae"
      },
      "badge_chal3": {
        "id": "badge_chal3",
        "title": "锈蚀放逐",
        "glyph": "⛓",
        "tint": "#a1887f"
      },
      "badge_chal4": {
        "id": "badge_chal4",
        "title": "血嗣克星",
        "glyph": "✝",
        "tint": "#e57373"
      },
      "badge_chal_all": {
        "id": "badge_chal_all",
        "title": "四门破封",
        "glyph": "✦",
        "tint": "#f0c36a"
      },
      "badge_unbroken_1": {
        "id": "badge_unbroken_1",
        "title": "未破之契·一",
        "glyph": "①",
        "tint": "#b9f6ca"
      },
      "badge_unbroken_2": {
        "id": "badge_unbroken_2",
        "title": "未破之契·二",
        "glyph": "②",
        "tint": "#b9f6ca"
      },
      "badge_unbroken_3": {
        "id": "badge_unbroken_3",
        "title": "未破之契·三",
        "glyph": "③",
        "tint": "#b9f6ca"
      },
      "badge_unbroken_4": {
        "id": "badge_unbroken_4",
        "title": "未破之契·四",
        "glyph": "④",
        "tint": "#b9f6ca"
      },
      "badge_contract_10": {
        "id": "badge_contract_10",
        "title": "契约学徒",
        "glyph": "📜",
        "tint": "#88c0a8"
      },
      "badge_contract_50": {
        "id": "badge_contract_50",
        "title": "契约执事",
        "glyph": "📜",
        "tint": "#66bb9a"
      },
      "badge_legend_10": {
        "id": "badge_legend_10",
        "title": "十件传奇",
        "glyph": "◆",
        "tint": "#ffe082"
      },
      "badge_sell_50": {
        "id": "badge_sell_50",
        "title": "熔炉清仓",
        "glyph": "💰",
        "tint": "#d4b483"
      },
      "badge_cliff_all": {
        "id": "badge_cliff_all",
        "title": "崖边学步",
        "glyph": "↓",
        "tint": "#78909c"
      },
      "badge_camp_100": {
        "id": "badge_camp_100",
        "title": "侧翼清扫",
        "glyph": "🐺",
        "tint": "#a5d6a7"
      },
      "badge_camp_500": {
        "id": "badge_camp_500",
        "title": "兽群克星",
        "glyph": "🐺",
        "tint": "#66bb6a"
      }
    },
    "achievements": {
      "clear_ch1": {
        "id": "clear_ch1",
        "category": "campaign",
        "title": "暮村落幕",
        "desc": "通关第 1 章（任意难度）",
        "condition": {
          "type": "clearChapter",
          "chapter": 1
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_ch1"
          },
          {
            "type": "currency",
            "id": "gold",
            "n": 25
          }
        ]
      },
      "clear_ch2": {
        "id": "clear_ch2",
        "category": "campaign",
        "title": "断桥落幕",
        "desc": "通关第 2 章（任意难度）",
        "condition": {
          "type": "clearChapter",
          "chapter": 2
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_ch2"
          },
          {
            "type": "currency",
            "id": "gold",
            "n": 30
          }
        ]
      },
      "clear_ch3": {
        "id": "clear_ch3",
        "category": "campaign",
        "title": "锈脉落幕",
        "desc": "通关第 3 章（任意难度）",
        "condition": {
          "type": "clearChapter",
          "chapter": 3
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_ch3"
          },
          {
            "type": "currency",
            "id": "gold",
            "n": 35
          }
        ]
      },
      "clear_ch4": {
        "id": "clear_ch4",
        "category": "campaign",
        "title": "祭坛落幕",
        "desc": "通关第 4 章（任意难度）",
        "condition": {
          "type": "clearChapter",
          "chapter": 4
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_ch4"
          },
          {
            "type": "currency",
            "id": "gold",
            "n": 40
          }
        ]
      },
      "all_normal": {
        "id": "all_normal",
        "category": "campaign",
        "title": "初息全境",
        "desc": "四章均以初息或更高难度通关",
        "condition": {
          "type": "allClearMin",
          "difficulty": "normal"
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_all_normal"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 3
          }
        ]
      },
      "all_nightmare": {
        "id": "all_nightmare",
        "category": "difficulty",
        "title": "噩梦全境",
        "desc": "四章均以噩梦或更高难度通关",
        "condition": {
          "type": "allClearMin",
          "difficulty": "nightmare"
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_all_nightmare"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 5
          }
        ]
      },
      "hell_ch4": {
        "id": "hell_ch4",
        "category": "difficulty",
        "title": "地狱终契",
        "desc": "以地狱难度通关第 4 章",
        "condition": {
          "type": "clearChapterMin",
          "chapter": 4,
          "difficulty": "hell"
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_hell4"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 8
          }
        ]
      },
      "chal_ch1": {
        "id": "chal_ch1",
        "category": "challenge",
        "title": "放逐回响",
        "desc": "首次击杀第 1 章挑战 BOSS",
        "condition": {
          "type": "challengeKill",
          "chapter": 1
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_chal1"
          }
        ]
      },
      "chal_ch2": {
        "id": "chal_ch2",
        "category": "challenge",
        "title": "放逐雾渊",
        "desc": "首次击杀第 2 章挑战 BOSS",
        "condition": {
          "type": "challengeKill",
          "chapter": 2
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_chal2"
          }
        ]
      },
      "chal_ch3": {
        "id": "chal_ch3",
        "category": "challenge",
        "title": "放逐锈蚀",
        "desc": "首次击杀第 3 章挑战 BOSS",
        "condition": {
          "type": "challengeKill",
          "chapter": 3
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_chal3"
          }
        ]
      },
      "chal_ch4": {
        "id": "chal_ch4",
        "category": "challenge",
        "title": "放逐血嗣",
        "desc": "首次击杀第 4 章挑战 BOSS",
        "condition": {
          "type": "challengeKill",
          "chapter": 4
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_chal4"
          }
        ]
      },
      "chal_all": {
        "id": "chal_all",
        "category": "challenge",
        "title": "四门破封",
        "desc": "四章挑战 BOSS 均曾首杀",
        "condition": {
          "type": "challengeAll"
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_chal_all"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 4
          }
        ]
      },
      "no_revive_1": {
        "id": "no_revive_1",
        "category": "combat",
        "title": "未破之契·一",
        "desc": "第 1 章零誓石复活通关",
        "condition": {
          "type": "clearNoRevive",
          "chapter": 1
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_unbroken_1"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 2
          }
        ]
      },
      "no_revive_2": {
        "id": "no_revive_2",
        "category": "combat",
        "title": "未破之契·二",
        "desc": "第 2 章零誓石复活通关",
        "condition": {
          "type": "clearNoRevive",
          "chapter": 2
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_unbroken_2"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 2
          }
        ]
      },
      "no_revive_3": {
        "id": "no_revive_3",
        "category": "combat",
        "title": "未破之契·三",
        "desc": "第 3 章零誓石复活通关",
        "condition": {
          "type": "clearNoRevive",
          "chapter": 3
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_unbroken_3"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 2
          }
        ]
      },
      "no_revive_4": {
        "id": "no_revive_4",
        "category": "combat",
        "title": "未破之契·四",
        "desc": "第 4 章零誓石复活通关",
        "condition": {
          "type": "clearNoRevive",
          "chapter": 4
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_unbroken_4"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 3
          }
        ]
      },
      "contract_10": {
        "id": "contract_10",
        "category": "combat",
        "title": "契约学徒",
        "desc": "累计完成 10 次契约",
        "condition": {
          "type": "statAtLeast",
          "key": "contractsDone",
          "n": 10
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_contract_10"
          },
          {
            "type": "currency",
            "id": "gold",
            "n": 40
          }
        ]
      },
      "contract_50": {
        "id": "contract_50",
        "category": "combat",
        "title": "契约执事",
        "desc": "累计完成 50 次契约",
        "condition": {
          "type": "statAtLeast",
          "key": "contractsDone",
          "n": 50
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_contract_50"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 3
          }
        ]
      },
      "legend_10": {
        "id": "legend_10",
        "category": "collect",
        "title": "十件传奇",
        "desc": "累计获得 10 件传奇装备",
        "condition": {
          "type": "statAtLeast",
          "key": "legendaryLooted",
          "n": 10
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_legend_10"
          }
        ]
      },
      "sell_50": {
        "id": "sell_50",
        "category": "collect",
        "title": "熔炉清仓",
        "desc": "累计出售 / 分解 50 件物品",
        "condition": {
          "type": "statAtLeast",
          "key": "itemsSold",
          "n": 50
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_sell_50"
          },
          {
            "type": "currency",
            "id": "gold",
            "n": 50
          }
        ]
      },
      "cliff_all": {
        "id": "cliff_all",
        "category": "explore",
        "title": "崖边学步",
        "desc": "???",
        "condition": {
          "type": "cliffAllChapters"
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_cliff_all"
          }
        ],
        "hidden": true
      },
      "camp_100": {
        "id": "camp_100",
        "category": "combat",
        "title": "侧翼清扫",
        "desc": "累计清空 100 处中立群落",
        "condition": {
          "type": "statAtLeast",
          "key": "campsCleared",
          "n": 100
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_camp_100"
          },
          {
            "type": "currency",
            "id": "gold",
            "n": 30
          }
        ]
      },
      "camp_500": {
        "id": "camp_500",
        "category": "combat",
        "title": "兽群克星",
        "desc": "累计清空 500 处中立群落",
        "condition": {
          "type": "statAtLeast",
          "key": "campsCleared",
          "n": 500
        },
        "rewards": [
          {
            "type": "badge",
            "badgeId": "badge_camp_500"
          },
          {
            "type": "currency",
            "id": "bloodSeal",
            "n": 4
          }
        ]
      }
    }
  },
  "balance": {
    "heroOpen": {
      "maxHpMul": 0.78,
      "atkMul": 0.75,
      "attrDelta": -2,
      "attrFloor": 3
    },
    "xp": {
      "perLevel": 90,
      "s1KillMul": 1.15,
      "pressureXpMul": 1.05,
      "mainline": {
        "base": 6,
        "perTier": 4
      },
      "camp": {
        "normal": 12,
        "elite": 20,
        "perTier": 5
      }
    },
    "levelUp": {
      "maxHp": 10,
      "atk": 1,
      "skillPts": 1,
      "attrPts": 3
    },
    "s1": {
      "gnollHpMul": 1.08
    },
    "stage": {
      "s2ShoreKills": 8
    },
    "farm": {
      "revisitBudgetMul": 1.35,
      "revisitCampCdMul": 0.85,
      "farmQuotaMul": 2,
      "revisitTargetMul": 2.4,
      "farmRoamGrid": 14,
      "farmRoamMinCampDist": 8,
      "farmRoamRosterMin": 2,
      "farmRoamRosterMax": 3,
      "firstPassRoamGrid": 16,
      "firstPassRoamMinCampDist": 10,
      "firstPassRoamBonus": 12
    },
    "spring": {
      "healRatio": 0.35,
      "manaRatio": 0.35,
      "cooldownSec": 90,
      "promptRadius": 4.5,
      "firstClearCount": 3,
      "revisitCount": 5
    },
    "camera": {
      "sizeBase": 11,
      "sizeCombat": 9.6,
      "narrowAspect": 1.55,
      "sizeNarrowBonus": 0.8,
      "wideAspect": 2.4,
      "sizeWideAdjust": -0.5,
      "pickTolerance": 0.6
    },
    "ads": {
      "_doc": "激励视频结算奖励。每局只能领一次；gold 按击杀折算，bloodSeal 固定 + 正式章加成。",
      "goldBase": 20,
      "goldPerKill": 4,
      "goldCap": 180,
      "bloodSealBase": 2,
      "bloodSealFormalBonus": 1,
      "units": {
        "_doc": "激励视频广告位 ID：按平台 + 广告位填。留空=该平台/该位未开通，本地走模拟广告、线上返回 no-ad-unit，不会崩。",
        "default": {
          "wechat": "",
          "douyin": "",
          "taptap": ""
        },
        "result_gold": {
          "wechat": "",
          "douyin": "",
          "taptap": ""
        },
        "daily_seal": {
          "wechat": "",
          "douyin": "",
          "taptap": ""
        }
      }
    },
    "grade": {
      "_doc": "结算评级。评分 = 击杀×killWeight + 通关分×clearBonus - 秒数×timePenalty - 阵亡×deathPenalty，再按阈值给 S/A/B/C。改这里就能调手感，不用改代码。",
      "killWeight": 12,
      "clearBonus": 500,
      "timePenalty": 0.6,
      "deathPenalty": 120,
      "thresholds": {
        "S": 900,
        "A": 620,
        "B": 340
      }
    },
    "meta": {
      "_doc": "元货币经济。血印目前唯一消耗口是重抽装备词条；订阅每日赠送血印，非订阅每日可看广告领少量。",
      "rerollBloodSeal": 3,
      "subDailyBloodSeal": 5,
      "dailyAdBloodSeal": 2,
      "subAdFree": true
    },
    "audio": {
      "_doc": "音频音量与节流。存在资源槽文件时按真实素材播，缺素材时按这些增益走合成音。",
      "masterGain": 0.9,
      "sfxGain": 0.85,
      "bgmGain": 0.4,
      "voiceGain": 0.9,
      "sfxMinGapMs": 25
    },
    "compliance": {
      "_doc": "上线合规层文案与开关。各平台审核都要看到健康忠告与适龄提示；文案改这里即可，不用改代码。",
      "enabled": true,
      "ageRating": "12+",
      "title": "猩红之约",
      "healthAdvice": "抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。",
      "privacy": "本作为单机小游戏，不收集、不上传你的个人信息；进度只保存在本机或平台云存档。",
      "storageKey": "scarlet-oath-compliance-v1",
      "approvalLine": "",
      "approval": {
        "_doc": "拿到证号后填这里：开始画面按抖音要求要标版号/软著号。留空则整行不显示。",
        "isbn": "",
        "copyright": "",
        "publisher": ""
      }
    },
    "share": {
      "_doc": "分享/发帖文案的公共部分。虎扑一键发帖认标题+正文，微信/抖音用标题做卡片标题。",
      "titlePrefix": "《猩红之约》战报",
      "tags": [
        "#猩红之约#"
      ],
      "board": "步行街"
    },
    "guard": {
      "_doc": "防沉迷本地兜底：连续游玩到 remindMinutes 弹一次休息提醒。平台侧有实名/防沉迷接口时以平台为准。",
      "reminderMinutes": 45,
      "remindText": "已连续游玩 {m} 分钟，起来走两步再回来。"
    }
  },
  "difficulty": {
    "order": [
      "normal",
      "nightmare",
      "hell"
    ],
    "difficulties": {
      "normal": {
        "id": "normal",
        "name": "血契·初息",
        "short": "初息",
        "torch": 1,
        "unlock": {
          "requires": null
        }
      },
      "nightmare": {
        "id": "nightmare",
        "name": "血契·噩梦",
        "short": "噩梦",
        "torch": 2,
        "unlock": {
          "requires": "normal",
          "chapter": 4,
          "toast": "血契加深——解锁 血契·噩梦"
        }
      },
      "hell": {
        "id": "hell",
        "name": "血契·地狱",
        "short": "地狱",
        "torch": 3,
        "unlock": {
          "requires": "nightmare",
          "chapter": 4,
          "toast": "血契灼烧——解锁 血契·地狱"
        }
      }
    },
    "areaLevel": {
      "normal": {
        "1": 5,
        "2": 12,
        "3": 20,
        "4": 28
      },
      "nightmare": {
        "1": 36,
        "2": 42,
        "3": 48,
        "4": 54
      },
      "hell": {
        "1": 60,
        "2": 68,
        "3": 76,
        "4": 85
      }
    },
    "scaling": {
      "normal": {
        "hp": 1,
        "atk": 1,
        "xp": 1,
        "gold": 1,
        "tcBonus": 0,
        "mf": 0,
        "fatigueStacks": 0,
        "campCdMul": 1,
        "eliteBonus": 0
      },
      "nightmare": {
        "hp": 2.2,
        "atk": 1.6,
        "xp": 1.4,
        "gold": 1.25,
        "tcBonus": 1,
        "mf": 0.1,
        "fatigueStacks": 1,
        "campCdMul": 0.85,
        "eliteBonus": 2
      },
      "hell": {
        "hp": 4,
        "atk": 2.5,
        "xp": 1.8,
        "gold": 1.5,
        "tcBonus": 2,
        "mf": 0.25,
        "fatigueStacks": 2,
        "campCdMul": 0.7,
        "eliteBonus": 3
      }
    },
    "mechanics": {
      "_doc": "难度专属机制。eliteBlast=精英/头目死亡爆裂（伤 2.x 格内英雄）；burnOnHit=被怪命中叠灼烧（逐跳掉血，最多 max 层）。删掉某个字段即关闭该机制。",
      "normal": {},
      "nightmare": {
        "eliteBlast": {
          "radius": 2.4,
          "maxHpPct": 0.12
        }
      },
      "hell": {
        "eliteBlast": {
          "radius": 2.8,
          "maxHpPct": 0.18
        },
        "burnOnHit": {
          "stacks": 1,
          "max": 3,
          "dpsPct": 0.02,
          "duration": 150,
          "tickEvery": 30
        }
      }
    }
  },
  "assets": {
    "root": "assets/",
    "items": {
      "sfx.atk": {
        "type": "sfx",
        "file": "audio/sfx/atk.mp3",
        "state": "done",
        "note": "普攻挥砍"
      },
      "sfx.hit": {
        "type": "sfx",
        "file": "audio/sfx/hit.mp3",
        "state": "done",
        "note": "命中"
      },
      "sfx.crit": {
        "type": "sfx",
        "file": "audio/sfx/crit.mp3",
        "state": "done",
        "note": "暴击"
      },
      "sfx.kill": {
        "type": "sfx",
        "file": "audio/sfx/kill.mp3",
        "state": "done",
        "note": "击杀"
      },
      "sfx.skill": {
        "type": "sfx",
        "file": "audio/sfx/skill.mp3",
        "state": "done",
        "note": "技能释放"
      },
      "sfx.ult": {
        "type": "sfx",
        "file": "audio/sfx/ult.mp3",
        "state": "done",
        "note": "大招"
      },
      "sfx.level": {
        "type": "sfx",
        "file": "audio/sfx/level.mp3",
        "state": "done",
        "note": "升级"
      },
      "sfx.loot": {
        "type": "sfx",
        "file": "audio/sfx/loot.mp3",
        "state": "done",
        "note": "拾取"
      },
      "sfx.chest": {
        "type": "sfx",
        "file": "audio/sfx/chest.mp3",
        "state": "done",
        "note": "开箱"
      },
      "sfx.hurt": {
        "type": "sfx",
        "file": "audio/sfx/hurt.mp3",
        "state": "done",
        "note": "受伤"
      },
      "sfx.boss": {
        "type": "sfx",
        "file": "audio/sfx/boss.mp3",
        "state": "done",
        "note": "头目阶段"
      },
      "sfx.heal": {
        "type": "sfx",
        "file": "audio/sfx/heal.mp3",
        "state": "done",
        "note": "治疗/泉水"
      },
      "sfx.ui_click": {
        "type": "sfx",
        "file": "audio/sfx/ui_click.mp3",
        "state": "done",
        "note": "按钮"
      },
      "sfx.ui_open": {
        "type": "sfx",
        "file": "audio/sfx/ui_open.mp3",
        "state": "done",
        "note": "面板打开"
      },
      "bgm.lobby": {
        "type": "bgm",
        "file": "audio/bgm/lobby.mp3",
        "state": "todo",
        "note": "大厅，60-90s 循环"
      },
      "bgm.ch1": {
        "type": "bgm",
        "file": "audio/bgm/ch1.mp3",
        "state": "todo",
        "note": "暮村，荒凉"
      },
      "bgm.ch2": {
        "type": "bgm",
        "file": "audio/bgm/ch2.mp3",
        "state": "todo",
        "note": "峡谷夜，紧张"
      },
      "bgm.ch3": {
        "type": "bgm",
        "file": "audio/bgm/ch3.mp3",
        "state": "todo",
        "note": "矿脉，机械感"
      },
      "bgm.ch4": {
        "type": "bgm",
        "file": "audio/bgm/ch4.mp3",
        "state": "todo",
        "note": "祭坛，压迫"
      },
      "bgm.boss": {
        "type": "bgm",
        "file": "audio/bgm/boss.mp3",
        "state": "todo",
        "note": "头目战"
      },
      "voice.lin.greet": {
        "type": "voice",
        "file": "audio/voice/lin_greet.mp3",
        "state": "todo",
        "note": "林川 初见"
      },
      "voice.kane.greet": {
        "type": "voice",
        "file": "audio/voice/kane_greet.mp3",
        "state": "todo",
        "note": "凯恩 初见"
      },
      "voice.orin.greet": {
        "type": "voice",
        "file": "audio/voice/orin_greet.mp3",
        "state": "todo",
        "note": "奥林 初见"
      },
      "voice.lin.battle": {
        "type": "voice",
        "file": "audio/voice/lin_battle.mp3",
        "state": "todo",
        "note": "林川 战斗呼喊"
      },
      "voice.kane.battle": {
        "type": "voice",
        "file": "audio/voice/kane_battle.mp3",
        "state": "todo",
        "note": "凯恩 战斗呼喊"
      },
      "voice.orin.battle": {
        "type": "voice",
        "file": "audio/voice/orin_battle.mp3",
        "state": "todo",
        "note": "奥林 战斗呼喊"
      },
      "portrait.lin": {
        "type": "portrait",
        "file": "portrait/lin.png",
        "state": "todo",
        "note": "对话立绘"
      },
      "portrait.kane": {
        "type": "portrait",
        "file": "portrait/kane.png",
        "state": "todo",
        "note": "对话立绘"
      },
      "portrait.orin": {
        "type": "portrait",
        "file": "portrait/orin.png",
        "state": "todo",
        "note": "对话立绘"
      },
      "ui.logo": {
        "type": "ui",
        "file": "ui/logo.png",
        "state": "todo",
        "note": "大厅标题"
      },
      "ui.cover": {
        "type": "ui",
        "file": "cover.webp",
        "state": "done",
        "note": "商店封面（现有）"
      },
      "ui.icon": {
        "type": "ui",
        "file": "icon.png",
        "state": "done",
        "note": "小游戏图标（现有）"
      },
      "icon.item.potion_heal": {
        "type": "icon",
        "file": "ui/item_potion_heal.png",
        "state": "todo",
        "note": "治疗药水（未做则由 IconKit 程序化绘制）"
      },
      "icon.item.potion_haste": {
        "type": "icon",
        "file": "ui/item_potion_haste.png",
        "state": "todo",
        "note": "疾行药剂（未做则由 IconKit 程序化绘制）"
      },
      "icon.item.potion_ward": {
        "type": "icon",
        "file": "ui/item_potion_ward.png",
        "state": "todo",
        "note": "护体药剂（未做则由 IconKit 程序化绘制）"
      },
      "icon.item.torch": {
        "type": "icon",
        "file": "ui/item_torch.png",
        "state": "todo",
        "note": "营地火把（未做则由 IconKit 程序化绘制）"
      },
      "icon.item.ore": {
        "type": "icon",
        "file": "ui/item_ore.png",
        "state": "todo",
        "note": "铁矿（未做则由 IconKit 程序化绘制）"
      },
      "icon.item.gem": {
        "type": "icon",
        "file": "ui/item_gem.png",
        "state": "todo",
        "note": "神秘宝石（未做则由 IconKit 程序化绘制）"
      },
      "icon.item.rune": {
        "type": "icon",
        "file": "ui/item_rune.png",
        "state": "todo",
        "note": "神速符（未做则由 IconKit 程序化绘制）"
      },
      "icon.item.book": {
        "type": "icon",
        "file": "ui/item_book.png",
        "state": "todo",
        "note": "属性之书（未做则由 IconKit 程序化绘制）"
      },
      "icon.slot.weapon": {
        "type": "icon",
        "file": "ui/slot_weapon.png",
        "state": "todo",
        "note": "装备槽·武器（未做则由 IconKit 程序化绘制）"
      },
      "icon.slot.shield": {
        "type": "icon",
        "file": "ui/slot_shield.png",
        "state": "todo",
        "note": "装备槽·盾牌（未做则由 IconKit 程序化绘制）"
      },
      "icon.slot.armor": {
        "type": "icon",
        "file": "ui/slot_armor.png",
        "state": "todo",
        "note": "装备槽·护甲（未做则由 IconKit 程序化绘制）"
      },
      "icon.slot.boots": {
        "type": "icon",
        "file": "ui/slot_boots.png",
        "state": "todo",
        "note": "装备槽·靴子（未做则由 IconKit 程序化绘制）"
      },
      "icon.slot.ring": {
        "type": "icon",
        "file": "ui/slot_ring.png",
        "state": "todo",
        "note": "装备槽·戒指（未做则由 IconKit 程序化绘制）"
      },
      "icon.slot.relic": {
        "type": "icon",
        "file": "ui/slot_relic.png",
        "state": "todo",
        "note": "装备槽·徽记（未做则由 IconKit 程序化绘制）"
      }
    }
  },
  "recipes": [
    {
      "id": "r_steel",
      "name": "精钢长剑",
      "needs": [
        "rusty_sword",
        "iron_ore"
      ],
      "out": "steel_sword"
    },
    {
      "id": "r_mshield",
      "name": "魔法护盾",
      "needs": [
        "wood_shield",
        "mystic_gem"
      ],
      "out": "magic_shield"
    },
    {
      "id": "r_wind",
      "name": "疾风靴",
      "needs": [
        "cloth_boots",
        "speed_rune"
      ],
      "out": "wind_boots"
    },
    {
      "id": "r_iarmor",
      "name": "铁甲",
      "needs": [
        "leather",
        "iron_ore"
      ],
      "out": "iron_armor"
    }
  ],
  "shop": [
    {
      "id": "buy_potion",
      "item": "potion",
      "cost": 25
    },
    {
      "id": "buy_haste",
      "item": "haste_potion",
      "cost": 30
    },
    {
      "id": "buy_ward",
      "item": "ward_potion",
      "cost": 30
    },
    {
      "id": "buy_leather",
      "item": "leather",
      "cost": 45,
      "equip": true
    },
    {
      "id": "buy_book",
      "item": "str_book",
      "cost": 60
    }
  ],
  "triggers": [
    {
      "id": "trg_boss1_drop",
      "name": "Lab头目掉落智力之书",
      "enabled": true,
      "initiallyOn": true,
      "folder": "战役/Lab",
      "events": [
        {
          "type": "unitDeath",
          "filter": {
            "boss": true
          }
        }
      ],
      "conditions": [
        {
          "type": "chapterIs",
          "chapter": "lab"
        },
        {
          "type": "flagIs",
          "key": "boss1",
          "value": false
        }
      ],
      "actions": [
        {
          "type": "giveItem",
          "itemId": "int_book",
          "count": 1,
          "to": "partyBag"
        },
        {
          "type": "setFlag",
          "key": "boss1",
          "value": true
        },
        {
          "type": "log",
          "text": "头目倒下，获得智力之书"
        }
      ]
    },
    {
      "id": "trg_formal_boss_vanguard",
      "name": "正式第一章血色先锋",
      "enabled": true,
      "initiallyOn": true,
      "folder": "战役/第一章",
      "events": [
        {
          "type": "unitDeath",
          "filter": {
            "unitId": "boss_vanguard"
          }
        }
      ],
      "conditions": [
        {
          "type": "chapterIs",
          "chapter": 1
        },
        {
          "type": "flagIs",
          "key": "boss1",
          "value": false
        }
      ],
      "actions": [
        {
          "type": "setFlag",
          "key": "boss1",
          "value": true
        },
        {
          "type": "log",
          "text": "血色先锋倒下，血契残页在余烬中浮现"
        }
      ]
    },
    {
      "id": "trg_boss2_badge",
      "name": "领主掉落血誓徽章",
      "enabled": true,
      "initiallyOn": true,
      "folder": "战役/第二章",
      "events": [
        {
          "type": "unitDeath",
          "filter": {
            "boss": true
          }
        }
      ],
      "conditions": [
        {
          "type": "chapterIs",
          "chapter": 2
        },
        {
          "type": "flagIs",
          "key": "boss2",
          "value": false
        }
      ],
      "actions": [
        {
          "type": "giveItem",
          "itemId": "blood_badge",
          "count": 1,
          "to": "autoEquip"
        },
        {
          "type": "setFlag",
          "key": "boss2",
          "value": true
        },
        {
          "type": "log",
          "text": "获得血誓徽章 — 终章将近"
        }
      ]
    },
    {
      "id": "trg_gold_40",
      "name": "凑齐40金",
      "enabled": true,
      "initiallyOn": true,
      "folder": "战役/Lab",
      "events": [
        {
          "type": "goldChanged"
        }
      ],
      "conditions": [
        {
          "type": "compare",
          "left": {
            "var": "gold"
          },
          "op": ">=",
          "right": 40
        },
        {
          "type": "chapterIs",
          "chapter": "lab"
        },
        {
          "type": "flagIs",
          "key": "goldOk",
          "value": false
        }
      ],
      "actions": [
        {
          "type": "setFlag",
          "key": "goldOk",
          "value": true
        }
      ]
    }
  ]
};
