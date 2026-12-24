// Beat The Melt: the game rules, ported 1:1 from web-game/src/game.ts (no Unity rendering here).
// Same seed -> same road as the web game, so daily tracks and challenges can match later.
using System;
using System.Collections.Generic;

namespace Kip
{
    public enum Kind { Chasm, Coin, Gate, Sale, Fee, Scooter, Magnet, Shield, Sip }
    public enum EvKind { Leap, Fell, LevelUp, Combo, Burst, Coin, Bank, Sale, Fee, Scooter, Jump, Lane, Caught, Booster, Blocked, AutoBank }

    public class Ent
    {
        public int id;
        public Kind kind;
        public int lane;
        /// <summary>Distance ahead of Kip along the road (metres); negative once passed.</summary>
        public float z;
        public bool done;
        /// <summary>Traffic drives the same way as you, a little slower.</summary>
        public float speed;
        public int variant;
    }

    public struct Ev
    {
        public EvKind kind;
        public int amount;
        public Kind booster;
    }

    public class State
    {
        public float time, speed = 16, distance, laneX, jumpT, pocket, banked, gap = 0.62f, melted;
        public int lane, coins, hits, banks, level = 1, streak, nextId = 1;
        public float levelSaved;
        public bool over, leap;
        public string outcome;
        public readonly List<Ent> ents = new List<Ent>();
        public float nextRowAt = 14, nextGateAt = 52;
        public readonly List<Ev> events = new List<Ev>();
        public Func<float> rng;
        public float hurtT;
        public float magnetT, shieldT, sipT, autoBankT;
        public float boostMeter = 0.35f, burstT;
    }

    public static class Rules
    {
        public const float LANE_W = 2.4f;
        public static readonly string[] VEHICLES = { "taxi", "car", "auto", "rider", "rider", "car", "taxi", "bus" };
        static readonly HashSet<string> JUMPABLE = new HashSet<string> { "taxi", "car", "rider", "bike" };
        public const float LEVEL_LEN = 440;
        public const int COIN_VALUE = 5;
        public const float MELT_RATE = 0.045f;
        public const float GROWTH_RATE = 0.004f;
        const float JUMP_TIME = 0.62f;
        const float LEAP_TIME = 1.5f;
        public const float JUMP_HEIGHT = 1.5f;
        const float VIEW = 130;
        public const float BURST_TIME = 2.2f;
        public const float MAGNET_TIME = 7, SHIELD_TIME = 12, SIP_TIME = 8;

        public static int JumpNeed(int level) => (int)Math.Round(220 * Math.Pow(1 + 0.3 * (level - 1), 1.3) / 10) * 10;

        /// <summary>mulberry32: small, fast, seedable (identical to the web version).</summary>
        public static Func<float> CreateRng(uint seed)
        {
            uint a = seed;
            return () =>
            {
                a += 0x6d2b79f5;
                uint t = a;
                t = (t ^ (t >> 15)) * (t | 1);
                t ^= t + (t ^ (t >> 7)) * (t | 61);
                return (float)(((t ^ (t >> 14))) / 4294967296.0);
            };
        }

        /// <summary>Today's track number (India time), so everyone plays the same road each day.</summary>
        public static uint DailySeed()
        {
            var ist = DateTime.UtcNow.AddHours(5.5);
            return (uint)(ist.Year * 10000 + ist.Month * 100 + ist.Day);
        }

        public static State Create(uint seed)
        {
            var s = new State { rng = CreateRng(seed) };
            while (s.nextRowAt < VIEW) SpawnRow(s);
            return s;
        }

        public static float Difficulty(State s)
        {
            float inLevel = (s.distance % LEVEL_LEN) / LEVEL_LEN;
            return Math.Min(1f, (s.level - 1) * 0.16f + inLevel * 0.12f);
        }

        public static void Input(State s, string dir)
        {
            if (s.over) return;
            if (dir == "jump")
            {
                if (s.jumpT <= 0) { s.jumpT = JUMP_TIME; s.events.Add(new Ev { kind = EvKind.Jump }); }
                return;
            }
            int next = Math.Max(-1, Math.Min(1, s.lane + (dir == "left" ? -1 : 1)));
            if (next != s.lane) { s.lane = next; s.events.Add(new Ev { kind = EvKind.Lane }); }
        }

        public static float JumpHeight(State s)
        {
            if (s.jumpT <= 0) { s.leap = false; return 0; }
            float total = s.leap ? LEAP_TIME : JUMP_TIME;
            float p = 1 - s.jumpT / total;
            return 4 * (s.leap ? 4.2f : JUMP_HEIGHT) * p * (1 - p);
        }

        public static bool Burst(State s)
        {
            if (s.over || s.boostMeter < 1 || s.burstT > 0) return false;
            s.boostMeter = 0;
            s.burstT = BURST_TIME;
            s.events.Add(new Ev { kind = EvKind.Burst });
            return true;
        }

        static void Add(State s, Kind kind, int lane, float z, float speed = 0)
        {
            s.ents.Add(new Ent { id = s.nextId++, kind = kind, lane = lane, z = z, speed = speed, variant = (int)(s.rng() * 8) });
        }

        static bool Any(State s, Predicate<Ent> p) { foreach (var e in s.ents) if (p(e)) return true; return false; }

        /// <summary>Lays out the next row of the road at s.nextRowAt (distance from the start).</summary>
        static void SpawnRow(State s)
        {
            float at = s.nextRowAt - s.distance;
            var r = s.rng;
            int lane = (int)(r() * 3) - 1;
            float progress = Difficulty(s);
            float levelEnd = (float)Math.Ceiling(s.nextRowAt / LEVEL_LEN) * LEVEL_LEN;
            // The Emergency Fund Jump at the end of each level.
            if (levelEnd - s.nextRowAt < 34)
            {
                if (!Any(s, e => e.kind == Kind.Chasm && Math.Abs(e.z + s.distance - levelEnd) < 1)) Add(s, Kind.Chasm, 0, levelEnd - s.distance);
                s.nextRowAt = levelEnd + 18;
                return;
            }
            if (levelEnd - s.nextRowAt < 70 && levelEnd - s.nextRowAt >= 34 && !Any(s, e => e.kind == Kind.Gate && Math.Abs(e.z + s.distance - (levelEnd - 40)) < 3))
            {
                Add(s, Kind.Gate, lane, levelEnd - 40 - s.distance);
                for (int i = 1; i <= 4; i++) Add(s, Kind.Coin, lane, levelEnd - 40 - s.distance - i * 2.6f);
            }
            if (Math.Abs(s.nextRowAt - (levelEnd - 40)) < 10) { s.nextRowAt = levelEnd - 40 + 10; return; }
            if (s.nextRowAt >= s.nextGateAt)
            {
                Add(s, Kind.Gate, lane, at);
                for (int i = 1; i <= 3; i++) Add(s, Kind.Coin, lane, at - i * 2.6f);
                s.nextGateAt += 62 + r() * 26;
                s.nextRowAt += 16;
                return;
            }
            // Gentle first stretch on level 1: coins only, then one hazard type at a time.
            float intro = s.level == 1 ? s.nextRowAt : float.PositiveInfinity;
            if (intro < 110)
            {
                int c = 4 + (int)(r() * 3);
                for (int i = 0; i < c; i++) Add(s, Kind.Coin, lane, at + i * 2.4f);
                s.nextRowAt += c * 2.4f + 7;
                return;
            }
            if (r() < 0.5f - progress * 0.1f)
            {
                int n = 4 + (int)(r() * 3);
                bool withFee = r() < 0.3f && s.nextRowAt + n * 2.4f + 14 < s.nextGateAt;
                for (int i = 0; i < n; i++) Add(s, Kind.Coin, lane, at + i * 2.4f);
                if (withFee) Add(s, Kind.Fee, lane, at + n * 2.4f + 2);
                else if (intro > 150 && s.nextRowAt + n * 2.4f + 14 < s.nextGateAt && r() < 0.22f)
                    Add(s, new[] { Kind.Magnet, Kind.Shield, Kind.Sip }[(int)(r() * 3)], lane, at + n * 2.4f + 2.4f);
                s.nextRowAt += n * 2.4f + (withFee ? 8 : 6);
                return;
            }
            if (s.nextGateAt - s.nextRowAt < 14)
            {
                for (int i = 0; i < 3; i++) Add(s, Kind.Coin, lane, at + i * 2.4f);
                s.nextRowAt = s.nextGateAt;
                return;
            }
            var kinds = intro < 190 ? new[] { Kind.Fee } : intro < 270 ? new[] { Kind.Fee, Kind.Sale } : new[] { Kind.Sale, Kind.Fee, Kind.Scooter, Kind.Scooter };
            var k1 = kinds[(int)(r() * kinds.Length)];
            Add(s, k1, lane, at, k1 == Kind.Scooter ? 5 + r() * 3 : 0);
            if (intro > 300 && r() < 0.35f + progress * 0.35f)
            {
                var other = new List<int>();
                foreach (int l in new[] { -1, 0, 1 }) if (l != lane) other.Add(l);
                int l2 = other[(int)(r() * 2)];
                var k2 = kinds[(int)(r() * kinds.Length)];
                Add(s, k2, l2, at + (r() < 0.5f ? 0 : 5), k2 == Kind.Scooter ? 5 + r() * 3 : 0);
                int free = 0;
                foreach (int l in new[] { -1, 0, 1 }) if (l != lane && l != l2) free = l;
                Add(s, Kind.Coin, free, at);
                Add(s, Kind.Coin, free, at + 2.4f);
            }
            s.nextRowAt += 12 + r() * 6 - progress * 4;
        }

        static void Hit(State s, Kind kind)
        {
            if (s.shieldT > 0)
            {
                s.shieldT = 0;
                s.hurtT = 0.2f;
                s.events.Add(new Ev { kind = EvKind.Blocked });
                return;
            }
            float share = kind == Kind.Sale ? 0.35f : kind == Kind.Scooter ? 0.3f : 0.2f;
            float lost = Math.Max(s.pocket * share, kind == Kind.Fee ? 3 : 4);
            float taken = Math.Min(lost, s.pocket);
            s.pocket -= taken;
            s.gap -= kind == Kind.Fee ? 0.1f : 0.17f;
            s.hits++;
            s.streak = 0;
            s.hurtT = 0.5f;
            var ek = kind == Kind.Sale ? EvKind.Sale : kind == Kind.Scooter ? EvKind.Scooter : EvKind.Fee;
            s.events.Add(new Ev { kind = ek, amount = (int)Math.Round(taken) });
        }

        public static void Step(State s, float dtRaw)
        {
            if (s.over) return;
            float dt = Math.Min(dtRaw, 0.05f);
            if (dt <= 0) return;
            s.time += dt;
            float progress = Difficulty(s);
            s.burstT = Math.Max(0, s.burstT - dt);
            s.speed = 16 + 16 * progress + (s.burstT > 0 ? 12 : 0);
            if (s.burstT > 0) s.gap += 0.05f * dt;
            float move = s.speed * dt;
            s.distance += move;
            s.jumpT = Math.Max(0, s.jumpT - dt);
            s.hurtT = Math.Max(0, s.hurtT - dt);
            s.laneX += Math.Sign(s.lane - s.laneX) * Math.Min(Math.Abs(s.lane - s.laneX), 9 * dt);

            // Inflation: idle money melts; banked money compounds.
            float melt = s.pocket * MELT_RATE * dt;
            s.pocket -= melt;
            s.melted += melt;
            s.banked *= 1 + GROWTH_RATE * dt;

            s.magnetT = Math.Max(0, s.magnetT - dt);
            s.sipT = Math.Max(0, s.sipT - dt);
            s.shieldT = Math.Max(0, s.shieldT - dt);
            if (s.sipT > 0)
            {
                s.autoBankT += dt;
                if (s.autoBankT >= 1 && s.pocket >= 1)
                {
                    s.autoBankT = 0;
                    float amount = s.pocket;
                    s.banked += amount;
                    s.levelSaved += amount;
                    s.pocket = 0;
                    s.gap += 0.015f;
                    s.events.Add(new Ev { kind = EvKind.AutoBank, amount = (int)Math.Round(amount) });
                }
            }

            // The Melt creeps up: faster later, and faster when you carry lots of idle cash.
            s.gap -= (0.018f + 0.03f * progress + Math.Min(s.pocket, 150) * 0.00012f) * dt;

            bool airborne = JumpHeight(s) > 0.55f;
            foreach (var e in s.ents)
            {
                if (e.done) { e.z -= move; continue; }
                e.z -= move - e.speed * dt;
                // Traffic changes lane around things ahead, or eases off behind them.
                if (e.speed > 0 && e.z > 8)
                {
                    if (Blocking(s, e, e.lane, 0, 9))
                    {
                        int freeLane = int.MinValue;
                        foreach (int l in new[] { e.lane - 1, e.lane + 1 })
                            if (l >= -1 && l <= 1 && !Blocking(s, e, l, -6, 12)) { freeLane = l; break; }
                        if (freeLane != int.MinValue) e.lane = freeLane;
                        else
                            foreach (var o in s.ents)
                                if (o != e && !o.done && o.lane == e.lane && o.kind != Kind.Coin && o.z > e.z && o.z < e.z + 9) { e.z = Math.Min(e.z, o.z - 7); break; }
                    }
                }
                if (e.z > 0.7f || e.z < -0.7f) continue;
                if (e.kind == Kind.Chasm)
                {
                    e.done = true;
                    int need = JumpNeed(s.level);
                    if (s.levelSaved >= need)
                    {
                        s.levelSaved = 0;
                        s.jumpT = LEAP_TIME;
                        s.leap = true;
                        s.level++;
                        s.gap = Math.Min(1, s.gap + 0.25f);
                        s.events.Add(new Ev { kind = EvKind.Leap, amount = need });
                        s.events.Add(new Ev { kind = EvKind.LevelUp, amount = s.level });
                    }
                    else
                    {
                        s.over = true;
                        s.outcome = "fell";
                        s.events.Add(new Ev { kind = EvKind.Fell, amount = need });
                        return;
                    }
                    continue;
                }
                float reach = e.kind == Kind.Coin && s.magnetT > 0 ? 2.5f : 0.45f;
                if (Math.Abs(e.lane - s.laneX) > reach) continue;
                switch (e.kind)
                {
                    case Kind.Coin:
                    {
                        e.done = true;
                        s.streak++;
                        int mult = s.streak >= 24 ? 3 : s.streak >= 10 ? 2 : 1;
                        if (s.streak == 10 || s.streak == 24) s.events.Add(new Ev { kind = EvKind.Combo, amount = mult });
                        s.pocket += COIN_VALUE * mult;
                        s.coins++;
                        s.gap += 0.0015f;
                        s.events.Add(new Ev { kind = EvKind.Coin, amount = COIN_VALUE });
                        break;
                    }
                    case Kind.Gate:
                    {
                        e.done = true;
                        float amount = s.pocket;
                        s.banked += amount;
                        s.levelSaved += amount;
                        s.pocket = 0;
                        s.banks++;
                        s.boostMeter = Math.Min(1, s.boostMeter + 0.12f + Math.Min(amount, 80) * 0.004f);
                        s.gap += amount > 0 ? 0.05f + Math.Min(amount, 120) * 0.0011f : 0.01f;
                        s.events.Add(new Ev { kind = EvKind.Bank, amount = (int)Math.Round(amount) });
                        break;
                    }
                    case Kind.Magnet:
                    case Kind.Shield:
                    case Kind.Sip:
                        e.done = true;
                        if (e.kind == Kind.Magnet) s.magnetT = MAGNET_TIME;
                        if (e.kind == Kind.Shield) s.shieldT = SHIELD_TIME;
                        if (e.kind == Kind.Sip) s.sipT = SIP_TIME;
                        s.gap += 0.02f;
                        s.events.Add(new Ev { kind = EvKind.Booster, booster = e.kind });
                        break;
                    case Kind.Fee:
                        if (airborne) break;
                        e.done = true;
                        Hit(s, Kind.Fee);
                        break;
                    case Kind.Scooter:
                        if (airborne && JUMPABLE.Contains(VEHICLES[e.variant % VEHICLES.Length])) break;
                        e.done = true;
                        Hit(s, Kind.Scooter);
                        break;
                    case Kind.Sale:
                        e.done = true;
                        Hit(s, Kind.Sale);
                        break;
                }
            }
            s.gap = Math.Min(1, s.gap);
            s.ents.RemoveAll(e => e.z <= -12);
            while (s.nextRowAt - s.distance < VIEW) SpawnRow(s);

            if (s.gap <= 0)
            {
                s.gap = 0;
                s.over = true;
                s.outcome = "caught";
                s.events.Add(new Ev { kind = EvKind.Caught });
            }
        }

        /// <summary>Demo mode: steer toward coins and gates, away from obstacles, jump FEE bars (as the web game).</summary>
        public static void Autopilot(State s)
        {
            if (s.over) return;
            float Value(int l)
            {
                float v = l == s.lane ? 0.5f : 0;
                foreach (var e in s.ents)
                {
                    if (e.done || e.z <= 0 || e.z >= 22 || e.lane != l) continue;
                    float near = 1 / (1 + e.z * 0.15f);
                    if (e.kind == Kind.Coin) v += near;
                    else if (e.kind == Kind.Gate) v += (s.pocket > 0 ? 6 : 1) * near;
                    else if (e.kind == Kind.Fee) v -= 0.5f * near;
                    else v -= 12 * near;
                }
                return v;
            }
            int best = s.lane;
            foreach (int l in new[] { -1, 0, 1 }) if (Value(l) > Value(best)) best = l;
            bool settled = Math.Abs(s.laneX - s.lane) < 0.2f;
            if (best < s.lane && settled) Input(s, "left");
            else if (best > s.lane && settled) Input(s, "right");
            foreach (var e in s.ents)
                if (!e.done && e.lane == s.lane && e.z < 4.5f && e.z > 1.5f && (e.kind == Kind.Fee || (e.kind == Kind.Scooter && JUMPABLE.Contains(VEHICLES[e.variant % VEHICLES.Length])))) { Input(s, "jump"); break; }
        }

        static bool Blocking(State s, Ent e, int lane, float from, float to)
        {
            foreach (var o in s.ents)
                if (o != e && !o.done && o.lane == lane && o.kind != Kind.Coin && o.z > e.z + from && o.z < e.z + to) return true;
            return false;
        }

        /// <summary>The run's score: savings banked plus distance travelled.</summary>
        public static int Score(State s) => (int)Math.Round(s.banked + s.distance / 4);
    }
}
