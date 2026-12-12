import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import className from 'licia/className'
import contain from 'licia/contain'
import filter from 'licia/filter'
import isEqual from 'licia/isEqual'
import map from 'licia/map'
import slice from 'licia/slice'
import toArr from 'licia/toArr'
import trim from 'licia/trim'
import renderApp from 'tinker-share/lib/renderApp'
import { XboxSVG } from './components/XboxSVG'
import { AxesSVG } from './components/AxesSVG'
import { YAxisCalibration } from './components/YAxisCalibration'
import './store'
import { colors, tw, panelStyle, BUTTON_COLORS, CONNECTED_GLOW } from './theme'
import { readGamepadState } from './lib/util'
import {
  isStandardMapping,
  loadYFactor,
  resolveYFactor,
  saveYFactor,
} from './lib/axis'
import type { GamepadState } from './types'
import enUS from './i18n/en-US.json'
import zhCN from './i18n/zh-CN.json'
import './index.scss'

const BUTTON_LABELS = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'Back',
  'Start',
  'L3',
  'R3',
  '↑',
  '↓',
  '←',
  '→',
]

const AXES_LABELS = ['leftX', 'leftY', 'rightX', 'rightY']

const DEFAULT_STATE: GamepadState = {
  leftX: 0,
  leftY: 0,
  rightX: 0,
  rightY: 0,
  l3Pressed: false,
  r3Pressed: false,
  lt: 0,
  rt: 0,
  lbPressed: false,
  rbPressed: false,
  APressed: false,
  BPressed: false,
  XPressed: false,
  YPressed: false,
  upPressed: false,
  downPressed: false,
  leftPressed: false,
  rightPressed: false,
  sharePressed: false,
  optionsPressed: false,
  connected: false,
  id: '',
  mapping: '',
  axes: [],
  buttonValues: [],
}

function GridOverlay() {
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{
        backgroundImage: colors.gridPattern,
        backgroundSize: '22px 22px',
      }}
    />
  )
}

function getConnectedIndices(gpads: (Gamepad | null)[]) {
  return map(
    filter(
      map(toArr(gpads), (g, i) => ({ g, i })),
      ({ g }) => g !== null && g.connected && g.buttons.length > 0,
    ),
    ({ i }) => i,
  )
}

function Gamepad() {
  const { t } = useTranslation()
  const [state, setState] = useState<GamepadState>(DEFAULT_STATE)
  const [connectedIndices, setConnectedIndices] = useState<number[]>([])
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [yFactor, setYFactor] = useState(1)
  const [calibrating, setCalibrating] = useState(false)
  const stateHashRef = useRef('')
  const deviceKeyRef = useRef('')

  useEffect(() => {
    const interval = setInterval(() => {
      const gpads = navigator.getGamepads()
      const connected = getConnectedIndices(gpads)

      setConnectedIndices((prev) =>
        isEqual(prev, connected) ? prev : connected,
      )

      setSelectedIndex((prev) => {
        if (contain(connected, prev)) return prev
        return connected[0] ?? 0
      })

      const gpad = gpads[selectedIndex]
      if (!gpad || !gpad.connected || !gpad.buttons) {
        setState((s) => (s.connected ? DEFAULT_STATE : s))
        stateHashRef.current = ''
        deviceKeyRef.current = ''
        return
      }

      // The browser renegotiates the mapping when the device re-enumerates, so
      // the stick sign has to be resolved again whenever that changes.
      const deviceKey = `${gpad.id}::${gpad.mapping}`
      if (deviceKey !== deviceKeyRef.current) {
        deviceKeyRef.current = deviceKey
        const calibrated = isStandardMapping(gpad.mapping)
          ? null
          : loadYFactor(gpad.id)
        setYFactor(resolveYFactor(gpad.mapping, calibrated))
        setCalibrating(!isStandardMapping(gpad.mapping) && calibrated === null)
      }

      const next = readGamepadState(gpad)
      const hash =
        next.buttonValues.join(',') +
        '|' +
        next.axes.join(',') +
        '|' +
        next.mapping
      if (hash === stateHashRef.current) return
      stateHashRef.current = hash
      setState(next)
    }, 10)
    return () => clearInterval(interval)
  }, [selectedIndex])

  const handleDetected = useCallback(
    (factor: number) => {
      if (state.id) saveYFactor(state.id, factor)
      setYFactor(factor)
      setCalibrating(false)
    },
    [state.id],
  )

  const handleSkip = useCallback(() => setCalibrating(false), [])

  if (connectedIndices.length === 0) {
    return (
      <div
        className={className(
          'h-screen flex items-center justify-center font-mono',
          tw.appBg,
        )}
      >
        <GridOverlay />
        <div className="relative text-center space-y-5">
          <div className="flex justify-center">
            <div className="relative flex items-center justify-center w-24 h-24">
              <div
                className={className(
                  'absolute inset-0 rounded-full border animate-ping-slow',
                  tw.waitingRing,
                )}
              />
              <div
                className={className(
                  'absolute inset-3 rounded-full border',
                  tw.waitingRingDim,
                )}
              />
              <span className="text-5xl animate-float">🎮</span>
            </div>
          </div>
          <div>
            <p
              className={className(
                'text-xs tracking-[0.25em] uppercase',
                tw.waitingText,
              )}
            >
              {t('waitingForInput')}
              <span className="animate-blink">_</span>
            </p>
            <p className="text-xs mt-2" style={{ color: tw.connectHint }}>
              {t('connectPrompt')}
            </p>
          </div>
        </div>
      </div>
    )
  }

  const deviceMatch = state.id.match(/^(.*?)\s*\(([^)]*)\)/)
  const deviceName = deviceMatch ? trim(deviceMatch[1]) : state.id
  const deviceSub = deviceMatch ? deviceMatch[2] : ''
  const standard = isStandardMapping(state.mapping)

  const getButtonStyle = (i: number, val: number) => {
    const pressed = val > 0
    if (!pressed) {
      return {
        background: 'transparent',
        border: `1px solid ${colors.panelBorder}`,
        color: colors.btnUnpressedText,
        boxShadow: 'none',
      }
    }
    if (BUTTON_COLORS[i]) {
      const c = BUTTON_COLORS[i]
      return {
        background: c.bg,
        border: `1px solid ${c.border}`,
        color: c.text,
        boxShadow: c.glow,
      }
    }
    return {
      background: colors.accentDim,
      border: `1px solid ${colors.accent}`,
      color: colors.accent,
      boxShadow: colors.accentGlow,
    }
  }

  return (
    <div
      className={className(
        'relative h-screen overflow-hidden flex flex-col font-mono',
        tw.appBg,
      )}
    >
      <GridOverlay />

      <div
        className="relative flex items-center justify-between px-3 py-2 shrink-0"
        style={{
          background: colors.panelBg,
          borderBottom: `1px solid ${colors.panelBorder}`,
        }}
      >
        <div className="min-w-0 flex-1">
          <div
            className="text-sm tracking-widest uppercase truncate"
            style={{ color: colors.accent }}
          >
            {deviceName}
          </div>
          {deviceSub ? (
            <div className={className('text-xs truncate', tw.sectionLabel)}>
              {deviceSub}
            </div>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 ml-3 shrink-0">
          {connectedIndices.length > 1
            ? map(connectedIndices, (idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedIndex(idx)}
                  className="text-xs tracking-widest uppercase px-2 py-0.5 rounded transition-colors"
                  style={{
                    border: `1px solid ${idx === selectedIndex ? colors.accent : colors.panelBorder}`,
                    color:
                      idx === selectedIndex
                        ? colors.accent
                        : colors.btnUnpressedText,
                    background:
                      idx === selectedIndex ? colors.accentDim : 'transparent',
                  }}
                >
                  P{idx + 1}
                </button>
              ))
            : null}
          <span
            className="text-xs tracking-widest uppercase"
            style={{ color: tw.sectionLabel }}
          >
            {standard ? t('mappingStandard') : t('mappingRaw')}
          </span>
          <div
            className={className(
              'w-1.5 h-1.5 rounded-full ml-1',
              tw.connectedDot,
            )}
            style={{ boxShadow: CONNECTED_GLOW }}
          />
          <span
            className="text-xs tracking-widest uppercase"
            style={{ color: tw.connectedText }}
          >
            {t('connected')}
          </span>
        </div>
      </div>

      <div className="relative flex flex-1 min-h-0 gap-2.5 p-2.5">
        <div className="flex flex-col gap-2 w-56 shrink-0">
          <div className="rounded p-2 space-y-2" style={panelStyle}>
            <div
              className={className(
                'text-xs tracking-[0.2em] uppercase',
                tw.sectionLabel,
              )}
            >
              {t('axes')}
            </div>
            {map(state.axes, (val, i) => {
              const label = AXES_LABELS[i]
                ? t(AXES_LABELS[i])
                : `${t('axisLabel')} ${i}`
              return (
                <div key={i} className="space-y-0.5">
                  <div className="flex justify-between text-xs">
                    <span className={tw.sectionLabel}>{label}</span>
                    <span className={tw.valueText}>{val.toFixed(3)}</span>
                  </div>
                  <div
                    className="relative h-1 rounded-full overflow-hidden"
                    style={{ background: colors.axisBar }}
                  >
                    <div
                      className="absolute top-0 bottom-0 w-px"
                      style={{ left: '50%', background: colors.panelBorder }}
                    />
                    <div
                      className="absolute top-0 h-full rounded-full"
                      style={{
                        background: colors.accent,
                        boxShadow: colors.accentGlow,
                        left: val >= 0 ? '50%' : `${((val + 1) / 2) * 100}%`,
                        width: `${Math.abs(val) * 50}%`,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          <div className="rounded p-2 flex-1" style={panelStyle}>
            <div
              className={className(
                'text-xs tracking-[0.2em] uppercase mb-2',
                tw.sectionLabel,
              )}
            >
              {t('buttons')}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {map(slice(state.buttonValues, 0, 16), (val, i) => (
                <div
                  key={i}
                  className="flex flex-col items-center justify-center text-xs rounded py-2 transition-none h-10"
                  style={getButtonStyle(i, val)}
                >
                  <span>{BUTTON_LABELS[i] ?? `B${i}`}</span>
                  {i === 6 || i === 7 ? (
                    <span className="text-[11px]">{val.toFixed(2)}</span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center gap-2 min-w-0 overflow-auto">
          <XboxSVG state={state} yFactor={yFactor} />
          <div className="-mt-4">
            <AxesSVG state={state} yFactor={yFactor} />
          </div>
        </div>
      </div>

      {calibrating && state.axes.length > 1 ? (
        <YAxisCalibration
          value={state.axes[1]}
          onDetected={handleDetected}
          onSkip={handleSkip}
        />
      ) : null}
    </div>
  )
}

renderApp(Gamepad, {
  'en-US': enUS,
  'zh-CN': zhCN,
})
