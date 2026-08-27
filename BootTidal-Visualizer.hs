:set -XOverloadedStrings
:set prompt ""

import Sound.Tidal.Context
import System.IO (hSetEncoding, stdout, utf8)
import Control.Concurrent (forkIO, threadDelay)
import Control.Concurrent.MVar (readMVar)
import qualified Sound.Osc.Fd as O
import Sound.Osc.Transport.Fd.Udp (openUdp)
import qualified Data.Map.Strict as Map
import Control.Monad (forever, forM_, when)
import Data.Coerce (coerce)
import Data.IORef (newIORef, readIORef, modifyIORef')
import qualified Control.Exception as E

hSetEncoding stdout utf8

let editorTarget = Target {oName = "editor", oAddress = "127.0.0.1", oPort = 6013, oLatency = 0.02, oSchedule = Pre BundleStamp, oWindow = Nothing, oHandshake = False, oBusPort = Nothing }
let editorShape = OSCContext "/editor/highlights"

-- No visualizer target in startStream — the background thread handles it.
tidal <- startStream (defaultConfig {cFrameTimespan = 1/50}) [(superdirtTarget {oLatency = 0.2}, [superdirtShape]), (editorTarget, [editorShape])]

:{
-- Visualizer lookahead thread -------------------------------------------------
-- Queries the current pattern for `previewSeconds` into the future and sends
-- the resulting events as OSC to the Pulsar visualizer plugin.
--
-- Protocol sent to UDP 57130:
--   /viz/sync  <batchId::int> <nowCycle::float> <cps::float> <previewCycles::float>
--   /dirt/play <key> <val> <key> <val> ...   (one per event, standard superdirt format)
--
-- The visualizer uses /viz/sync to anchor its clock and clear stale future events.

let vizPreviewSeconds = 12.0 :: Double
    vizIntervalUs     = 200000 :: Int          -- 200 ms between queries
    vizPort           = 57130 :: Int

    -- Convert a Tidal Value to an OSC Datum
    valToD :: Value -> O.Datum
    valToD (VF x)      = O.float x
    valToD (VN x)      = O.float x
    valToD (VI x)      = O.int32 x
    valToD (VS x)      = O.string x
    valToD (VR x)      = O.float (fromRational x :: Double)
    valToD (VB True)    = O.int32 (1 :: Int)
    valToD (VB False)   = O.int32 (0 :: Int)
    valToD _            = O.string ""

    -- Build one /dirt/play OSC message from an event
    eventToMsg :: Double -> Event ValueMap -> O.Message
    eventToMsg cps e =
      let vals  = value e
          wop   = wholeOrPart e
          cyc   = fromRational (start wop) :: Double
          dur   = fromRational (stop wop - start wop) :: Double
          delta = if cps > 0 then dur / cps else dur
          extra = Map.fromList
                    [ ("cycle",  VF cyc)
                    , ("cps",    VF cps)
                    , ("delta",  VF delta)
                    ]
          combined = Map.union vals extra        -- vals takes precedence
          pairs    = concatMap (\(k,v) -> [O.string k, valToD v])
                              (Map.toList combined)
      in O.Message "/dirt/play" pairs

    vizThread :: IO ()
    vizThread = do
      udp     <- openUdp "127.0.0.1" vizPort
      batchRef <- newIORef (0 :: Int)
      forever $ do
        -- Read current state
        pMap     <- readMVar (sPMapMV tidal)
        sMap     <- readMVar (sStateMV tidal)
        sGlobalF <- readMVar (sGlobalFMV tidal)
        cpsR     <- streamGetcps tidal
        nowR     <- streamGetnow tidal
        let cps     = fromRational cpsR :: Double
            now     = nowR
            preview = toRational (vizPreviewSeconds * cps)
            pat     = sGlobalF $ playStack pMap
            sMap'   = Map.insert "_cps" (VF cps) sMap
            events  = filter eventHasOnset
                    $ queryArc pat (Arc now (now + preview))

        -- Bump batch counter
        modifyIORef' batchRef (+1)
        batch <- readIORef batchRef

        -- Send sync + events (catch errors if visualizer not yet listening)
        E.catch (do
          O.sendMessage udp $ O.Message "/viz/sync"
            [ O.int32 batch
            , O.float (fromRational now :: Double)
            , O.float cps
            , O.float (fromRational preview :: Double)
            ]
          forM_ events $ \e ->
            O.sendMessage udp (eventToMsg cps e)
          ) (\(_ :: E.SomeException) -> return ())

        threadDelay vizIntervalUs
:}

_ <- forkIO vizThread

:{
let only = (hush >>)
    p = streamReplace tidal
    hush = streamHush tidal
    panic = do hush
               once $ sound "superpanic"
    list = streamList tidal
    mute = streamMute tidal
    unmute = streamUnmute tidal
    unmuteAll = streamUnmuteAll tidal
    unsoloAll = streamUnsoloAll tidal
    solo = streamSolo tidal
    unsolo = streamUnsolo tidal
    once = streamOnce tidal
    first = streamFirst tidal
    asap = once
    nudgeAll = streamNudgeAll tidal
    all = streamAll tidal
    resetCycles = streamResetCycles tidal
    setCycle = streamSetCycle tidal
    setcps = asap . cps
    getcps = streamGetcps tidal
    getnow = streamGetnow tidal
    xfade i = transition tidal True (Sound.Tidal.Transition.xfadeIn 4) i
    xfadeIn i t = transition tidal True (Sound.Tidal.Transition.xfadeIn t) i
    histpan i t = transition tidal True (Sound.Tidal.Transition.histpan t) i
    wait i t = transition tidal True (Sound.Tidal.Transition.wait t) i
    waitT i f t = transition tidal True (Sound.Tidal.Transition.waitT f t) i
    jump i = transition tidal True (Sound.Tidal.Transition.jump) i
    jumpIn i t = transition tidal True (Sound.Tidal.Transition.jumpIn t) i
    jumpIn' i t = transition tidal True (Sound.Tidal.Transition.jumpIn' t) i
    jumpMod i t = transition tidal True (Sound.Tidal.Transition.jumpMod t) i
    jumpMod' i t p = transition tidal True (Sound.Tidal.Transition.jumpMod' t p) i
    mortal i lifespan release = transition tidal True (Sound.Tidal.Transition.mortal lifespan release) i
    interpolate i = transition tidal True (Sound.Tidal.Transition.interpolate) i
    interpolateIn i t = transition tidal True (Sound.Tidal.Transition.interpolateIn t) i
    clutch i = transition tidal True (Sound.Tidal.Transition.clutch) i
    clutchIn i t = transition tidal True (Sound.Tidal.Transition.clutchIn t) i
    anticipate i = transition tidal True (Sound.Tidal.Transition.anticipate) i
    anticipateIn i t = transition tidal True (Sound.Tidal.Transition.anticipateIn t) i
    forId i t = transition tidal False (Sound.Tidal.Transition.mortalOverlay t) i
    d1 = p 1 . (|< orbit 0)
    d2 = p 2 . (|< orbit 1)
    d3 = p 3 . (|< orbit 2)
    d4 = p 4 . (|< orbit 3)
    d5 = p 5 . (|< orbit 4)
    d6 = p 6 . (|< orbit 5)
    d7 = p 7 . (|< orbit 6)
    d8 = p 8 . (|< orbit 7)
    d9 = p 9 . (|< orbit 8)
    d10 = p 10 . (|< orbit 9)
    d11 = p 11 . (|< orbit 10)
    d12 = p 12 . (|< orbit 11)
    d13 = p 13
    d14 = p 14
    d15 = p 15
    d16 = p 16
:}

:{
let getState = streamGet tidal
    setI = streamSetI tidal
    setF = streamSetF tidal
    setS = streamSetS tidal
    setR = streamSetR tidal
    setB = streamSetB tidal
:}

:set prompt "tidal> "
:set prompt-cont ""

default (Pattern String, Integer, Double)
