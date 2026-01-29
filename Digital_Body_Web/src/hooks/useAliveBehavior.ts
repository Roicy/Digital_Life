import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { VRM } from '@pixiv/three-vrm';
import * as THREE from 'three';

interface AliveBehaviorProps {
  vrm: VRM | null;
  expression: string;
  isThinking: boolean;
}

// --- 1. 动作库定义 (请在这里调整姿势) ---
// 提示：VRM T-pose 下，手臂 Z 轴旋转：右手负数向下，左手正数向下
const POSE_LIBRARY = {
  // 默认待机：自然下垂
  idle: {
    rightArm: { z: 1.3, x: 0.1 }, 
    leftArm:  { z: -1.3, x: 0.1 },
    spine:    { x: 0, y: 0 },
    neck:     { x: 0, y: 0 }
  },
  // 思考中：托腮/歪头
  thinking: {
    rightArm: { z: -0.5, x: 0.3 }, // 手微抬
    leftArm:  { z: 1.3, x: 0.1 },
    spine:    { x: 0.05 },
    neck:     { z: -0.1, x: -0.1 } // 歪头思考
  },
  // 开心：挥手 (动态动作，这里定义基准位置)
  happy: {
    rightArm: { z: -0.5, x: 0 },   // 举手准备挥动
    leftArm:  { z: -1.3 },
    spine:    { y: 0 },
    neck:     { z: -0.05 }
  },
  // 惊讶：双手微张
  surprised: {
    rightArm: { z: -1.0, x: 0.5 },
    leftArm:  { z: 1.0, x: 0.5 },
    spine:    { x: -0.1 },
    neck:     { x: -0.1 }
  },
  // 悲伤：低头
  sad: {
    rightArm: { z: -1.2, x: 0.2 },
    leftArm:  { z: 1.2, x: 0.2 },
    spine:    { x: 0.15 }, // 驼背
    neck:     { x: 0.2 }   // 低头
  },
  // 随机Idle：稍息/换重心
  idle_shift: {
    rightArm: { z: -1.25, x: 0.05 },
    leftArm:  { z: 1.35, x: 0.1 },
    spine:    { y: 0.05 }, // 身体微侧
    neck:     { y: -0.1 }  // 头微转
  }
};

export function useAliveBehavior({ vrm, expression, isThinking }: AliveBehaviorProps) {
  // --- 状态管理 ---
  // currentAction: 当前正在播放的动作名称
  const [currentAction, setCurrentAction] = useState('idle');
  
  // 计时器 Ref (避免由于 State 更新导致重渲染卡顿)
  const actionTimeoutRef = useRef<number | null>(null);
  const nextIdleMoveTime = useRef(0); // 下一次随机动作的时间点
  
  // 缓存骨骼当前旋转 (用于平滑过渡)
  const rigRotation = useRef({
    spine: new THREE.Euler(0, 0, 0),
    neck: new THREE.Euler(0, 0, 0),
    rightArm: new THREE.Euler(0, 0, -1.3),
    leftArm: new THREE.Euler(0, 0, 1.3),
  });
  
  const blinkTimer = useRef(0);

  // --- 2. 情绪触发逻辑 (Trigger System) ---
  useEffect(() => {
    // 优先级 1: 思考模式 (最高，持续直到 isThinking 结束)
    if (isThinking) {
      setCurrentAction('thinking');
      return;
    }

    // 优先级 2: 情绪触发 (临时动作)
    // 只有当表情不是 neutral 且不是 thinking 时触发
    if (expression !== 'neutral' && expression !== 'thinking') {
      // 触发对应情绪动作
      const actionName = POSE_LIBRARY[expression as keyof typeof POSE_LIBRARY] ? expression : 'idle';
      setCurrentAction(actionName);
      console.log(`🎬 触发情绪动作: ${actionName}`);

      // 设置定时器：3秒后自动回退到 idle
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
      actionTimeoutRef.current = window.setTimeout(() => {
        console.log(`↩️ 动作结束，回归 Idle`);
        setCurrentAction('idle');
      }, 3000); // 3秒后放下手
    } else {
      // 如果是 neutral，直接回 idle
      setCurrentAction('idle');
    }

    return () => {
      if (actionTimeoutRef.current) clearTimeout(actionTimeoutRef.current);
    };
  }, [expression, isThinking]);


  // --- 3. 动画循环 (Animation Loop) ---
  useFrame((state, delta) => {
    if (!vrm || !vrm.humanoid) return;
    const t = state.clock.getElapsedTime();

    // === A. 决策层：决定当前目标姿势 ===
    let targetPose = POSE_LIBRARY['idle'];
    let activeName = currentAction;

    // 随机 Idle 逻辑: 如果当前是 idle，每隔几秒随机切换一个小动作
    if (currentAction === 'idle') {
      if (t > nextIdleMoveTime.current) {
        // 5% 概率进入 idle_shift，否则保持标准 idle
        if (Math.random() < 0.3) {
           activeName = 'idle_shift';
        } else {
           activeName = 'idle';
        }
        // 下一次判定在 5~10 秒后
        nextIdleMoveTime.current = t + 5 + Math.random() * 5;
      }
      // 如果触发了随机动作，临时覆盖目标
      if (activeName === 'idle_shift') targetPose = POSE_LIBRARY['idle_shift'];
    } 
    else {
      // 如果不是 idle (是 thinking 或 happy)，直接取对应 Pose
      targetPose = POSE_LIBRARY[currentAction as keyof typeof POSE_LIBRARY] || POSE_LIBRARY['idle'];
    }


    // === B. 驱动层：计算并应用旋转 ===
    
    // 1. 获取目标值 (Base Pose)
    let { spine, neck, rightArm, leftArm } = targetPose;
    
    // 深拷贝数值防止污染 POSE_LIBRARY
    let t_spine = { ...spine };
    let t_neck = { ...neck };
    let t_rArm = { ...rightArm };
    let t_lArm = { ...leftArm };

    // 2. 叠加呼吸 (Breathing - 永远存在)
    t_spine.x = (t_spine.x || 0) + Math.sin(t * 1.5) * 0.02;
    t_spine.y = (t_spine.y || 0) + Math.cos(t * 1.0) * 0.01;

    // 3. 叠加程序化动画 (Procedural Animation)
    // 如果是开心状态，让挥手动作动起来 (而不是僵住)
    if (currentAction === 'happy') {
       // 快速挥手
       t_rArm.z = (t_rArm.z || 0) + Math.sin(t * 12) * 0.2; 
       t_rArm.x = (t_rArm.x || 0) + Math.cos(t * 12) * 0.1;
    }
    
    // 如果是 Idle，头部跟随鼠标 (Look At)
    if (currentAction === 'idle') {
       const pointer = state.pointer;
       t_neck.y = (t_neck.y || 0) - pointer.x * 0.2; 
       t_neck.x = (t_neck.x || 0) + pointer.y * 0.2;
    }


    // === C. 执行层：Lerp 平滑过渡 ===
    const lerpSpeed = 4.0 * delta; // 调整这个值改变动作切换速度

    const applyBone = (boneName: string, targetRot: any, currentRot: THREE.Euler) => {
      const bone = vrm.humanoid?.getNormalizedBoneNode(boneName as any);
      if (!bone) return;

      // 插值
      currentRot.x = THREE.MathUtils.lerp(currentRot.x, targetRot.x || 0, lerpSpeed);
      currentRot.y = THREE.MathUtils.lerp(currentRot.y, targetRot.y || 0, lerpSpeed);
      currentRot.z = THREE.MathUtils.lerp(currentRot.z, targetRot.z || 0, lerpSpeed);

      bone.rotation.set(currentRot.x, currentRot.y, currentRot.z);
    };

    applyBone('spine', t_spine, rigRotation.current.spine);
    applyBone('neck', t_neck, rigRotation.current.neck);
    applyBone('rightUpperArm', t_rArm, rigRotation.current.rightArm); // 右手
    applyBone('leftUpperArm', t_lArm, rigRotation.current.leftArm);   // 左手


    // === D. 眨眼逻辑 ===
    blinkTimer.current -= delta;
    if (blinkTimer.current <= 0) {
      blinkTimer.current = Math.random() * 4 + 2;
      if (vrm.expressionManager) {
        vrm.expressionManager.setValue('blink', 1);
        setTimeout(() => vrm.expressionManager?.setValue('blink', 0), 100);
      }
    }

    vrm.update(delta);
  });
}