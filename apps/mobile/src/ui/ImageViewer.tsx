// @ts-nocheck
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Image, Modal, PanResponder, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { Icon } from './Icon';

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function touchDistance(a, b) {
  const dx = a.pageX - b.pageX;
  const dy = a.pageY - b.pageY;
  return Math.max(1, Math.sqrt(dx * dx + dy * dy));
}

function touchMidpoint(a, b) {
  return {
    x: (a.pageX + b.pageX) / 2,
    y: (a.pageY + b.pageY) / 2,
  };
}

export function ImageViewer({ visible, uri, onClose }) {
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const transformRef = useRef({ scale: 1, x: 0, y: 0 });
  const gestureRef = useRef({
    mode: 'none',
    moved: false,
    startedAt: 0,
    startPageX: 0,
    startPageY: 0,
    startX: 0,
    startY: 0,
    pinchDist: 1,
    pinchScale: 1,
    pinchPointX: 0,
    pinchPointY: 0,
  });
  const tapRef = useRef({ at: 0, x: 0, y: 0 });
  const stageRef = useRef(null);
  const stageOriginRef = useRef({ x: 0, y: 0 });
  const layoutRef = useRef({ width: 0, height: 0 });
  const baseSizeRef = useRef({ width: 0, height: 0 });
  const [layout, setLayout] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState({ width: 0, height: 0 });

  const baseSize = useMemo(() => {
    if (!natural.width || !natural.height || !layout.width || !layout.height) {
      return { width: 0, height: 0 };
    }
    const fit = Math.min(layout.width / natural.width, layout.height / natural.height);
    return {
      width: natural.width * fit,
      height: natural.height * fit,
    };
  }, [natural, layout]);

  useEffect(() => {
    baseSizeRef.current = baseSize;
  }, [baseSize]);

  useEffect(() => {
    transformRef.current = { scale: 1, x: 0, y: 0 };
    tapRef.current = { at: 0, x: 0, y: 0 };
    gestureRef.current.mode = 'none';
    scale.setValue(1);
    translateX.setValue(0);
    translateY.setValue(0);
    setNatural({ width: 0, height: 0 });
    if (!visible || !uri) return undefined;
    let cancelled = false;
    Image.getSize(
      uri,
      (width, height) => {
        if (!cancelled && width > 0 && height > 0) setNatural({ width, height });
      },
      () => {
        if (cancelled) return;
        const fallback = layoutRef.current;
        if (fallback.width > 0 && fallback.height > 0) {
          setNatural({ width: fallback.width, height: fallback.height });
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [visible, uri, scale, translateX, translateY]);

  const relativePoint = useCallback((pageX, pageY) => {
    const origin = stageOriginRef.current;
    const viewport = layoutRef.current;
    return {
      x: pageX - origin.x - viewport.width / 2,
      y: pageY - origin.y - viewport.height / 2,
    };
  }, []);

  const applyTransform = useCallback((next, animated = false) => {
    const nextScale = clamp(Number(next.scale) || 1, MIN_SCALE, MAX_SCALE);
    const viewport = layoutRef.current;
    const size = baseSizeRef.current;
    const maxX = Math.max(0, (size.width * nextScale - viewport.width) / 2);
    const maxY = Math.max(0, (size.height * nextScale - viewport.height) / 2);
    const x = clamp(Number(next.x) || 0, -maxX, maxX);
    const y = clamp(Number(next.y) || 0, -maxY, maxY);
    transformRef.current = { scale: nextScale, x, y };
    if (!animated) {
      scale.setValue(nextScale);
      translateX.setValue(x);
      translateY.setValue(y);
      return;
    }
    Animated.parallel([
      Animated.spring(scale, {
        toValue: nextScale,
        friction: 8,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.spring(translateX, {
        toValue: x,
        friction: 8,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: y,
        friction: 8,
        tension: 80,
        useNativeDriver: true,
      }),
    ]).start();
  }, [scale, translateX, translateY]);

  const beginPan = useCallback((touch) => {
    const gesture = gestureRef.current;
    const current = transformRef.current;
    gesture.mode = 'pan';
    gesture.startPageX = touch.pageX;
    gesture.startPageY = touch.pageY;
    gesture.startX = current.x;
    gesture.startY = current.y;
  }, []);

  const beginPinch = useCallback((a, b) => {
    const gesture = gestureRef.current;
    const current = transformRef.current;
    const mid = touchMidpoint(a, b);
    const relative = relativePoint(mid.x, mid.y);
    gesture.mode = 'pinch';
    gesture.moved = true;
    gesture.pinchDist = touchDistance(a, b);
    gesture.pinchScale = current.scale;
    gesture.pinchPointX = (relative.x - current.x) / current.scale;
    gesture.pinchPointY = (relative.y - current.y) / current.scale;
  }, [relativePoint]);

  const handleGrant = useCallback((event) => {
    scale.stopAnimation();
    translateX.stopAnimation();
    translateY.stopAnimation();
    const touches = event.nativeEvent.touches || [];
    const gesture = gestureRef.current;
    gesture.mode = 'none';
    gesture.moved = false;
    gesture.startedAt = Date.now();
    if (touches.length >= 2) {
      beginPinch(touches[0], touches[1]);
    } else if (touches.length === 1) {
      beginPan(touches[0]);
    }
  }, [beginPan, beginPinch, scale, translateX, translateY]);

  const handleMove = useCallback((event) => {
    const touches = event.nativeEvent.touches || [];
    const gesture = gestureRef.current;
    if (touches.length >= 2) {
      if (gesture.mode !== 'pinch') beginPinch(touches[0], touches[1]);
      const distance = touchDistance(touches[0], touches[1]);
      const mid = touchMidpoint(touches[0], touches[1]);
      const relative = relativePoint(mid.x, mid.y);
      const nextScale = clamp(
        gesture.pinchScale * (distance / gesture.pinchDist),
        MIN_SCALE,
        MAX_SCALE
      );
      applyTransform({
        scale: nextScale,
        x: relative.x - nextScale * gesture.pinchPointX,
        y: relative.y - nextScale * gesture.pinchPointY,
      });
      return;
    }
    if (touches.length === 1) {
      if (gesture.mode !== 'pan') beginPan(touches[0]);
      const dx = touches[0].pageX - gesture.startPageX;
      const dy = touches[0].pageY - gesture.startPageY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) gesture.moved = true;
      applyTransform({
        scale: transformRef.current.scale,
        x: gesture.startX + dx,
        y: gesture.startY + dy,
      });
    }
  }, [applyTransform, beginPan, beginPinch, relativePoint]);

  const finishGesture = useCallback((event) => {
    const gesture = gestureRef.current;
    const current = transformRef.current;
    gesture.mode = 'none';
    const isTap = !gesture.moved && Date.now() - gesture.startedAt < 260;
    if (isTap) {
      const changed = event.nativeEvent.changedTouches && event.nativeEvent.changedTouches[0];
      if (changed) {
        const now = Date.now();
        const lastTap = tapRef.current;
        const near = Math.abs(changed.pageX - lastTap.x) < 48
          && Math.abs(changed.pageY - lastTap.y) < 48;
        if (now - lastTap.at < 320 && near) {
          tapRef.current = { at: 0, x: 0, y: 0 };
          if (current.scale > 1.05) {
            applyTransform({ scale: 1, x: 0, y: 0 }, true);
          } else {
            const relative = relativePoint(changed.pageX, changed.pageY);
            const nextScale = Math.min(DOUBLE_TAP_SCALE, MAX_SCALE);
            applyTransform({
              scale: nextScale,
              x: relative.x - nextScale * ((relative.x - current.x) / current.scale),
              y: relative.y - nextScale * ((relative.y - current.y) / current.scale),
            }, true);
          }
          return;
        }
        tapRef.current = { at: now, x: changed.pageX, y: changed.pageY };
      }
    }
    if (current.scale <= MIN_SCALE + 0.02) {
      applyTransform({ scale: 1, x: 0, y: 0 }, false);
      return;
    }
    applyTransform(current, false);
  }, [applyTransform, relativePoint]);

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: handleGrant,
    onPanResponderMove: handleMove,
    onPanResponderRelease: finishGesture,
    onPanResponderTerminate: finishGesture,
  }), [finishGesture, handleGrant, handleMove]);

  const handleLayout = useCallback((event) => {
    const { width, height } = event.nativeEvent.layout;
    layoutRef.current = { width, height };
    setLayout({ width, height });
    requestAnimationFrame(() => {
      if (!stageRef.current) return;
      stageRef.current.measureInWindow?.((x, y) => {
        stageOriginRef.current = { x, y };
      });
    });
  }, []);

  const handleImageLoad = useCallback((event) => {
    const source = event && event.nativeEvent && event.nativeEvent.source;
    if (source && source.width > 0 && source.height > 0) {
      setNatural((previous) => (
        previous.width === source.width && previous.height === source.height
          ? previous
          : { width: source.width, height: source.height }
      ));
    }
  }, []);

  return (
    <Modal
      visible={visible && !!uri}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.mask}>
        <View
          ref={stageRef}
          collapsable={false}
          style={styles.stage}
          onLayout={handleLayout}
          {...panResponder.panHandlers}
        >
          {baseSize.width > 0 ? (
            <Animated.Image
              source={{ uri }}
              resizeMode="contain"
              onLoad={handleImageLoad}
              style={[
                styles.image,
                {
                  width: baseSize.width,
                  height: baseSize.height,
                  transform: [{ translateX }, { translateY }, { scale }],
                },
              ]}
            />
          ) : (
            <Image
              source={{ uri }}
              resizeMode="contain"
              onLoad={handleImageLoad}
              style={styles.fallbackImage}
            />
          )}
        </View>
        <Text pointerEvents="none" style={styles.hint}>双指缩放 · 拖动查看</Text>
        <TouchableOpacity
          style={styles.close}
          onPress={onClose}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="close" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  mask: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.96)',
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    backgroundColor: 'transparent',
  },
  fallbackImage: {
    width: '100%',
    height: '100%',
  },
  close: {
    position: 'absolute',
    top: 44,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    elevation: 2,
  },
  hint: {
    position: 'absolute',
    bottom: 34,
    alignSelf: 'center',
    color: 'rgba(255,255,255,0.55)',
    fontSize: 11,
    letterSpacing: 0.3,
  },
});
