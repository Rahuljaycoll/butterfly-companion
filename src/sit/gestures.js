function set(targets, bone, x, y, z) {
  targets[bone] = { x, y, z };
}

export const SIT_GESTURES = [
  {
    id: 'wave_right',
    duration: 2.8,
    apply(targets, t) {
      const w = Math.sin(t * 10.5);
      set(targets, 'head', -0.04, 0, -0.1);
      set(targets, 'rightUpperArm', -0.08, 0.22, -0.68);
      set(targets, 'rightLowerArm', 0, 0.2, -1.05 + w * 0.34);
      set(targets, 'rightHand', 0, 0, w * 0.18);
    }
  },
  {
    id: 'wave_left',
    duration: 2.8,
    apply(targets, t) {
      const w = Math.sin(t * 10.5);
      set(targets, 'head', -0.04, 0, 0.1);
      set(targets, 'leftUpperArm', -0.08, -0.22, 0.68);
      set(targets, 'leftLowerArm', 0, -0.2, 1.05 + w * 0.34);
      set(targets, 'leftHand', 0, 0, -w * 0.18);
    }
  },
  {
    id: 'double_wave',
    duration: 2.9,
    apply(targets, t) {
      const w = Math.sin(t * 11);
      set(targets, 'head', -0.05, 0, Math.sin(t * 4) * 0.08);
      set(targets, 'leftUpperArm', -0.06, -0.18, 0.62);
      set(targets, 'leftLowerArm', 0, -0.22, 1.02 + w * 0.3);
      set(targets, 'rightUpperArm', -0.06, 0.18, -0.62);
      set(targets, 'rightLowerArm', 0, 0.22, -1.02 - w * 0.3);
    }
  },
  {
    id: 'stretch_arms',
    duration: 3.4,
    apply(targets, t, p) {
      const s = Math.sin(p * Math.PI);
      set(targets, 'spine', -0.12 * s, 0, Math.sin(t * 3) * 0.04);
      set(targets, 'head', -0.18 * s, 0, 0);
      set(targets, 'leftUpperArm', -0.25, -0.1, 0.85 * s - 0.6 * (1 - s));
      set(targets, 'leftLowerArm', 0, -0.2, 0.18);
      set(targets, 'rightUpperArm', -0.25, 0.1, -0.85 * s + 0.6 * (1 - s));
      set(targets, 'rightLowerArm', 0, 0.2, -0.18);
    }
  },
  {
    id: 'chin_rest',
    duration: 3.8,
    apply(targets, t) {
      const nod = Math.sin(t * 1.8) * 0.04;
      set(targets, 'head', 0.08 + nod, -0.12, -0.16);
      set(targets, 'rightUpperArm', -0.78, 0.12, 0.86);
      set(targets, 'rightLowerArm', 0, 1.48, -0.35);
      set(targets, 'rightHand', 0.1, 0, 0.1);
    }
  },
  {
    id: 'hand_on_cheek_l',
    duration: 3.6,
    apply(targets, t) {
      const sway = Math.sin(t * 2.2) * 0.04;
      set(targets, 'head', 0.04, 0.1, 0.2 + sway);
      set(targets, 'leftUpperArm', -0.72, -0.18, -0.72);
      set(targets, 'leftLowerArm', 0, -1.52, 0.4);
      set(targets, 'leftHand', 0.12, 0, -0.15);
    }
  },
  {
    id: 'clap_soft',
    duration: 2.6,
    apply(targets, t) {
      const clap = 0.5 + 0.5 * Math.sin(t * 13);
      set(targets, 'head', 0.03, 0, Math.sin(t * 4) * 0.06);
      set(targets, 'leftUpperArm', -0.78, -0.24 - clap * 0.2, -1.0);
      set(targets, 'leftLowerArm', 0, -1.15 - clap * 0.25, 0.15);
      set(targets, 'rightUpperArm', -0.78, 0.24 + clap * 0.2, 1.0);
      set(targets, 'rightLowerArm', 0, 1.15 + clap * 0.25, -0.15);
    }
  },
  {
    id: 'cover_mouth_giggle',
    duration: 3.0,
    apply(targets, t) {
      const g = Math.sin(t * 12) * 0.04;
      set(targets, 'head', 0.12 + g, -0.08, 0.12);
      set(targets, 'spine', 0.08, 0, 0.03);
      set(targets, 'rightUpperArm', -0.82, 0.28, 0.78);
      set(targets, 'rightLowerArm', 0, 1.72, -0.35 + g);
    }
  },
  {
    id: 'salute_right',
    duration: 2.8,
    apply(targets, t) {
      set(targets, 'head', -0.04, 0, -0.06);
      set(targets, 'rightUpperArm', -0.52, 0.35, 0.32);
      set(targets, 'rightLowerArm', 0, 1.68, -0.45);
      set(targets, 'rightHand', 0, -0.15, Math.sin(t * 3) * 0.05);
    }
  },
  {
    id: 'hands_behind_head',
    duration: 4.0,
    apply(targets, t) {
      const b = Math.sin(t * 2) * 0.03;
      set(targets, 'spine', -0.06 + b, 0, 0);
      set(targets, 'head', -0.08, Math.sin(t * 1.4) * 0.08, 0);
      set(targets, 'leftUpperArm', -0.35, 0.2, 0.25);
      set(targets, 'leftLowerArm', 0, -1.78, 0.55);
      set(targets, 'rightUpperArm', -0.35, -0.2, -0.25);
      set(targets, 'rightLowerArm', 0, 1.78, -0.55);
    }
  },
  {
    id: 'shrug',
    duration: 2.8,
    apply(targets, t, p) {
      const s = Math.sin(p * Math.PI);
      set(targets, 'head', 0.05, 0, 0.16 * s);
      set(targets, 'leftShoulder', 0, 0, 0.22 * s);
      set(targets, 'rightShoulder', 0, 0, -0.22 * s);
      set(targets, 'leftUpperArm', -0.12, -0.25, -0.95);
      set(targets, 'leftLowerArm', 0, -1.05, 0.35 * s);
      set(targets, 'rightUpperArm', -0.12, 0.25, 0.95);
      set(targets, 'rightLowerArm', 0, 1.05, -0.35 * s);
    }
  },
  {
    id: 'arms_crossed',
    duration: 3.8,
    apply(targets, t) {
      set(targets, 'spine', 0.02, 0, Math.sin(t * 1.6) * 0.025);
      set(targets, 'head', 0.04, 0, -0.08);
      set(targets, 'leftUpperArm', -0.52, -0.32, -1.02);
      set(targets, 'leftLowerArm', 0, -1.48, 0.12);
      set(targets, 'rightUpperArm', -0.62, 0.35, 1.02);
      set(targets, 'rightLowerArm', 0, 1.52, -0.12);
    }
  },
  {
    id: 'hands_behind_back',
    duration: 3.8,
    apply(targets, t) {
      set(targets, 'chest', -0.08, 0, Math.sin(t * 1.8) * 0.02);
      set(targets, 'head', -0.05, Math.sin(t * 1.5) * 0.1, 0.06);
      set(targets, 'leftUpperArm', 0.38, 0.18, -1.24);
      set(targets, 'leftLowerArm', 0, -0.42, 0);
      set(targets, 'rightUpperArm', 0.38, -0.18, 1.24);
      set(targets, 'rightLowerArm', 0, 0.42, 0);
    }
  },
  {
    id: 'reach_up_sky',
    duration: 3.2,
    apply(targets, t, p) {
      const s = Math.sin(p * Math.PI);
      set(targets, 'head', -0.22 * s, 0.12 * s, -0.08 * s);
      set(targets, 'leftUpperArm', -0.3, -0.12, 0.95 * s - 0.5 * (1 - s));
      set(targets, 'leftLowerArm', 0, -0.15, 0.15);
      set(targets, 'leftHand', 0, 0, Math.sin(t * 5) * 0.14);
    }
  },
  {
    id: 'heart_hands_chest',
    duration: 3.4,
    apply(targets, t) {
      const b = Math.sin(t * 3.5) * 0.03;
      set(targets, 'head', 0.08, 0, 0.12 + b);
      set(targets, 'leftUpperArm', -0.58, -0.28, -1.08);
      set(targets, 'leftLowerArm', 0, -1.42, 0.2);
      set(targets, 'rightUpperArm', -0.58, 0.28, 1.08);
      set(targets, 'rightLowerArm', 0, 1.42, -0.2);
    }
  },
  {
    id: 'pat_lap',
    duration: 3.0,
    apply(targets, t) {
      const tapL = Math.sin(t * 9.5) * 0.12;
      const tapR = Math.sin(t * 9.5 + Math.PI) * 0.12;
      set(targets, 'head', 0.08, 0, Math.sin(t * 4.5) * 0.08);
      set(targets, 'leftUpperArm', -0.28 + tapL * 0.5, -0.14, -1.2);
      set(targets, 'leftLowerArm', 0, -0.82 - tapL, 0.08);
      set(targets, 'rightUpperArm', -0.28 + tapR * 0.5, 0.14, 1.2);
      set(targets, 'rightLowerArm', 0, 0.82 + tapR, -0.08);
    }
  },
  {
    id: 'hair_tuck_r',
    duration: 3.0,
    apply(targets, t, p) {
      const s = Math.sin(p * Math.PI);
      set(targets, 'head', 0.06, -0.14 * s, -0.14 * s);
      set(targets, 'rightUpperArm', -0.62, 0.25, 0.35);
      set(targets, 'rightLowerArm', 0, 1.58, -0.45 - Math.sin(t * 4) * 0.12);
    }
  },
  {
    id: 'hair_tuck_l',
    duration: 3.0,
    apply(targets, t, p) {
      const s = Math.sin(p * Math.PI);
      set(targets, 'head', 0.06, 0.14 * s, 0.14 * s);
      set(targets, 'leftUpperArm', -0.62, -0.25, -0.35);
      set(targets, 'leftLowerArm', 0, -1.58, 0.45 + Math.sin(t * 4) * 0.12);
    }
  },
  {
    id: 'peekaboo',
    duration: 3.2,
    apply(targets, t, p) {

      const cover = p < 0.55 ? Math.sin((p / 0.55) * Math.PI * 0.5) : Math.max(0, 1 - (p - 0.55) / 0.25);
      set(targets, 'head', 0.06 * cover - 0.06 * (1 - cover), 0, Math.sin(t * 5) * 0.08 * (1 - cover));
      set(targets, 'leftUpperArm', -0.76 * cover - 0.15 * (1 - cover), -0.26 * cover, -0.52 * cover + 0.5 * (1 - cover));
      set(targets, 'leftLowerArm', 0, -1.65 * cover - 0.4 * (1 - cover), 0.32 * cover);
      set(targets, 'rightUpperArm', -0.76 * cover - 0.15 * (1 - cover), 0.26 * cover, 0.52 * cover - 0.5 * (1 - cover));
      set(targets, 'rightLowerArm', 0, 1.65 * cover + 0.4 * (1 - cover), -0.32 * cover);
    }
  },
  {
    id: 'swing_cheer',
    duration: 2.9,
    apply(targets, t) {
      const pump = Math.sin(t * 9);
      set(targets, 'spine', 0.04, 0, pump * 0.04);
      set(targets, 'head', -0.04, 0, pump * 0.08);
      set(targets, 'leftUpperArm', -0.35 + pump * 0.25, -0.15, -0.2 + Math.max(0, pump) * 0.35);
      set(targets, 'leftLowerArm', 0, -0.75, 0.45);
      set(targets, 'rightUpperArm', -0.35 - pump * 0.25, 0.15, 0.2 - Math.max(0, -pump) * 0.35);
      set(targets, 'rightLowerArm', 0, 0.75, -0.45);
    }
  }
];
