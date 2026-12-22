// The HUD, menu and game-over screens, built with uGUI from code (same look as the web game:
// teal chips with cream outlines, a Jump Fund bar, a Boost button in the thumb zone).
using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Kip
{
    public class Hud
    {
        static readonly Color Teal = new Color(0.08f, 0.29f, 0.33f);
        static readonly Color Cream = new Color(1f, 0.96f, 0.86f);
        static readonly Color Mustard = new Color(0.96f, 0.79f, 0.3f);
        static readonly Color Melt = new Color(0.55f, 0.36f, 0.96f);

        public Action onPlay, onBoost;
        readonly Font font;
        readonly RectTransform safe;
        readonly Text level, idle, banked, fundTxt, toast, bannerBig, bannerSmall, warn, loading, overText, bestText;
        readonly Image fundFill, boostFill;
        readonly RectTransform boostBtn, menu, over, bannerRoot;
        readonly GameObject[] playUi;
        float toastT, bannerT;
        Sprite round;

        public Hud(Font font)
        {
            this.font = font;
            round = RoundSprite();
            if (UnityEngine.Object.FindAnyObjectByType<EventSystem>() == null)
            {
                var es = new GameObject("EventSystem");
                es.AddComponent<EventSystem>();
                es.AddComponent<StandaloneInputModule>();
            }
            var canvasGo = new GameObject("HUD");
            var canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1080, 1920);
            scaler.matchWidthOrHeight = 0.5f;
            canvasGo.AddComponent<GraphicRaycaster>();

            // Everything lives inside the safe area (notches, home indicator).
            safe = MakeRect(canvasGo.transform, "Safe", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            FitSafeArea();

            // Top: level chip, idle and banked, Jump Fund bar.
            level = Chip(safe, "LEVEL 1", new Vector2(0, 1), new Vector2(40, -40), new Vector2(300, 96), Teal, Cream, 46);
            idle = Chip(safe, "Idle ₹0", new Vector2(0, 1), new Vector2(40, -150), new Vector2(300, 80), new Color(0.95f, 0.92f, 1f), Melt, 38);
            banked = Chip(safe, "Banked ₹0", new Vector2(1, 1), new Vector2(-40, -150), new Vector2(360, 80), new Color(0.88f, 0.98f, 0.92f), new Color(0.08f, 0.54f, 0.33f), 38);
            var fund = Panel(safe, "Fund", new Vector2(0.5f, 1), new Vector2(0, -260), new Vector2(1000, 86), Teal);
            Label(fund, "JUMP FUND", new Vector2(0, 0.5f), new Vector2(30, 0), new Vector2(260, 60), Cream, 30, TextAnchor.MiddleLeft);
            var bar = Panel(fund, "Bar", new Vector2(0.5f, 0.5f), new Vector2(40, 0), new Vector2(380, 26), new Color(1f, 0.96f, 0.86f, 0.25f));
            fundFill = Panel(bar, "Fill", new Vector2(0, 0.5f), Vector2.zero, new Vector2(380, 26), Mustard).GetComponent<Image>();
            fundFill.rectTransform.pivot = new Vector2(0, 0.5f);
            fundFill.type = Image.Type.Filled;
            fundFill.fillMethod = Image.FillMethod.Horizontal;
            fundTxt = Label(fund, "₹0 / ₹220", new Vector2(1, 0.5f), new Vector2(-30, 0), new Vector2(260, 60), Cream, 32, TextAnchor.MiddleRight);
            warn = Label(safe, "The Melt is eating your idle coins!", new Vector2(0.5f, 1), new Vector2(0, -350), new Vector2(900, 60), Color.white, 30, TextAnchor.MiddleCenter);
            Outline(warn, Melt);

            toast = Label(safe, "", new Vector2(0.5f, 0.5f), new Vector2(0, 80), new Vector2(1000, 90), Color.white, 50, TextAnchor.MiddleCenter);
            Outline(toast, Color.white, 3);
            bannerRoot = MakeRect(safe, "Banner", new Vector2(0.5f, 0.7f), new Vector2(0.5f, 0.7f), Vector2.zero, new Vector2(1000, 220));
            bannerBig = Label(bannerRoot, "", new Vector2(0.5f, 0.5f), new Vector2(0, 30), new Vector2(1000, 140), Mustard, 110, TextAnchor.MiddleCenter);
            Outline(bannerBig, Teal, 5);
            bannerSmall = Label(bannerRoot, "", new Vector2(0.5f, 0.5f), new Vector2(0, -70), new Vector2(1000, 60), Cream, 38, TextAnchor.MiddleCenter);
            Outline(bannerSmall, Teal, 3);

            // Boost: one big button in the thumb zone.
            var b = Panel(safe, "Boost", new Vector2(0.5f, 0), new Vector2(0, 60), new Vector2(520, 120), Teal);
            boostBtn = b;
            var btn = b.gameObject.AddComponent<Button>();
            btn.onClick.AddListener(() => onBoost?.Invoke());
            Label(b, "BOOST", new Vector2(0, 0.5f), new Vector2(40, 0), new Vector2(200, 80), Cream, 44, TextAnchor.MiddleLeft);
            var bb = Panel(b, "Meter", new Vector2(1, 0.5f), new Vector2(-40, 0), new Vector2(230, 30), new Color(1f, 0.96f, 0.86f, 0.25f));
            bb.pivot = new Vector2(1, 0.5f);
            boostFill = Panel(bb, "Fill", new Vector2(0, 0.5f), Vector2.zero, new Vector2(230, 30), new Color(0.18f, 0.83f, 0.75f)).GetComponent<Image>();
            boostFill.rectTransform.pivot = new Vector2(0, 0.5f);
            boostFill.type = Image.Type.Filled;
            boostFill.fillMethod = Image.FillMethod.Horizontal;

            // Menu.
            menu = Panel(safe, "Menu", new Vector2(0.5f, 0.5f), new Vector2(0, -200), new Vector2(900, 620), new Color(0.06f, 0.16f, 0.18f, 0.9f));
            var title = Label(menu, "Beat The Melt", new Vector2(0.5f, 1), new Vector2(0, -110), new Vector2(860, 140), Cream, 96, TextAnchor.MiddleCenter);
            Outline(title, Melt, 4);
            Label(menu, "Grab coins. Bank them at INVEST gates.\nIdle money melts. Save for the Jump!", new Vector2(0.5f, 0.5f), new Vector2(0, 40), new Vector2(820, 140), Cream, 36, TextAnchor.MiddleCenter);
            bestText = Label(menu, "", new Vector2(0.5f, 0.5f), new Vector2(0, -60), new Vector2(820, 60), Mustard, 34, TextAnchor.MiddleCenter);
            MakeButton(menu, "PLAY", new Vector2(0.5f, 0), new Vector2(0, 110), () => onPlay?.Invoke());

            // Game over.
            over = Panel(safe, "Over", new Vector2(0.5f, 0.5f), new Vector2(0, -100), new Vector2(940, 760), new Color(0.06f, 0.16f, 0.18f, 0.92f));
            Label(over, "RUN OVER", new Vector2(0.5f, 1), new Vector2(0, -90), new Vector2(860, 120), Mustard, 80, TextAnchor.MiddleCenter);
            overText = Label(over, "", new Vector2(0.5f, 0.5f), new Vector2(0, 40), new Vector2(860, 380), Cream, 38, TextAnchor.MiddleCenter);
            MakeButton(over, "PLAY AGAIN", new Vector2(0.5f, 0), new Vector2(0, 110), () => onPlay?.Invoke());

            loading = Label(safe, "Loading…", new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(900, 100), Cream, 54, TextAnchor.MiddleCenter);
            Outline(loading, Teal, 3);

            playUi = new[] { level.transform.parent.gameObject, idle.transform.parent.gameObject, banked.transform.parent.gameObject, fund.gameObject, boostBtn.gameObject };
            ShowMenu(false, 0);
            ShowOver(false, null);
            SetPlaying(false);
        }

        // ---- Public -------------------------------------------------------------------------------
        public void ShowLoading(bool on) => loading.gameObject.SetActive(on);

        public void ShowMenu(bool on, int best)
        {
            menu.gameObject.SetActive(on);
            bestText.text = best > 0 ? $"Your best: ₹{best}" : "";
            SetPlaying(!on);
        }

        public void ShowOver(bool on, string text)
        {
            over.gameObject.SetActive(on);
            if (text != null) overText.text = text;
            if (on) SetPlaying(false);
        }

        void SetPlaying(bool on)
        {
            foreach (var g in playUi) g.SetActive(on);
            if (!on) warn.gameObject.SetActive(false);
        }

        public void Toast(string text, Color c, float secs)
        {
            toast.text = text;
            toast.color = c;
            toastT = secs;
        }

        public void Banner(string big, string small)
        {
            bannerBig.text = big;
            bannerSmall.text = small;
            bannerT = 1.6f;
        }

        public bool OverUI(Vector2 screenPos) =>
            (boostBtn.gameObject.activeInHierarchy && RectTransformUtility.RectangleContainsScreenPoint(boostBtn, screenPos)) ||
            menu.gameObject.activeInHierarchy || over.gameObject.activeInHierarchy;

        public void Update(State s, float dt)
        {
            level.text = $"LEVEL {s.level}";
            idle.text = $"Idle ₹{Mathf.RoundToInt(s.pocket)}";
            banked.text = $"Banked ₹{Mathf.RoundToInt(s.banked)}";
            int need = Rules.JumpNeed(s.level);
            fundFill.fillAmount = Mathf.Clamp01(s.levelSaved / need);
            fundFill.color = s.levelSaved >= need ? new Color(0.29f, 0.87f, 0.5f) : Mustard;
            fundTxt.text = $"₹{Mathf.RoundToInt(s.levelSaved)} / ₹{need}";
            boostFill.fillAmount = s.boostMeter;
            boostFill.color = s.boostMeter >= 1 ? Mustard : new Color(0.18f, 0.83f, 0.75f);
            warn.gameObject.SetActive(!s.over && s.gap < 0.3f && s.pocket > 10);

            toastT -= dt;
            var tc = toast.color;
            tc.a = Mathf.Clamp01(toastT * 4);
            toast.color = tc;
            bannerT -= dt;
            bannerRoot.gameObject.SetActive(bannerT > 0);
            if (bannerT > 0) bannerRoot.localScale = Vector3.one * (1 + Mathf.Max(0, bannerT - 1.4f) * 1.5f);
        }

        // ---- Building blocks ----------------------------------------------------------------------
        void FitSafeArea()
        {
            var a = Screen.safeArea;
            var min = new Vector2(a.xMin / Screen.width, a.yMin / Screen.height);
            var max = new Vector2(a.xMax / Screen.width, a.yMax / Screen.height);
            safe.anchorMin = min;
            safe.anchorMax = max;
        }

        static RectTransform MakeRect(Transform parent, string name, Vector2 aMin, Vector2 aMax, Vector2 pos, Vector2 size)
        {
            var go = new GameObject(name, typeof(RectTransform));
            var r = go.GetComponent<RectTransform>();
            r.SetParent(parent, false);
            r.anchorMin = aMin;
            r.anchorMax = aMax;
            r.anchoredPosition = pos;
            r.sizeDelta = size;
            return r;
        }

        RectTransform Panel(Transform parent, string name, Vector2 anchor, Vector2 pos, Vector2 size, Color c)
        {
            var r = MakeRect(parent, name, anchor, anchor, pos, size);
            r.pivot = new Vector2(anchor.x, anchor.y);
            var img = r.gameObject.AddComponent<Image>();
            img.sprite = round;
            img.type = Image.Type.Sliced;
            img.color = c;
            return r;
        }

        Text Label(Transform parent, string text, Vector2 anchor, Vector2 pos, Vector2 size, Color c, int fontSize, TextAnchor align)
        {
            var r = MakeRect(parent, "Text", anchor, anchor, pos, size);
            r.pivot = new Vector2(anchor.x, anchor.y);
            if (align == TextAnchor.MiddleCenter) r.pivot = new Vector2(0.5f, r.pivot.y);
            var t = r.gameObject.AddComponent<Text>();
            t.font = font;
            t.text = text;
            t.fontSize = fontSize;
            t.fontStyle = FontStyle.Bold;
            t.color = c;
            t.alignment = align;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            return t;
        }

        Text Chip(Transform parent, string text, Vector2 anchor, Vector2 pos, Vector2 size, Color bg, Color fg, int fontSize)
        {
            var p = Panel(parent, "Chip", anchor, pos, size, bg);
            var o = p.gameObject.AddComponent<UnityEngine.UI.Outline>();
            o.effectColor = Cream;
            o.effectDistance = new Vector2(4, -4);
            var t = Label(p, text, new Vector2(0.5f, 0.5f), Vector2.zero, size, fg, fontSize, TextAnchor.MiddleCenter);
            t.rectTransform.pivot = new Vector2(0.5f, 0.5f);
            return t;
        }

        void MakeButton(Transform parent, string text, Vector2 anchor, Vector2 pos, Action click)
        {
            var p = Panel(parent, "Button", anchor, pos, new Vector2(560, 130), Mustard);
            var b = p.gameObject.AddComponent<Button>();
            b.onClick.AddListener(() => click());
            var t = Label(p, text, new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(560, 130), Teal, 56, TextAnchor.MiddleCenter);
            t.rectTransform.pivot = new Vector2(0.5f, 0.5f);
        }

        static void Outline(Text t, Color c, float d = 2)
        {
            var o = t.gameObject.AddComponent<UnityEngine.UI.Outline>();
            o.effectColor = c;
            o.effectDistance = new Vector2(d, -d);
        }

        /// <summary>A white rounded rectangle, 9-sliced, used for every chip, panel and button.</summary>
        static Sprite RoundSprite()
        {
            const int S = 64, R = 24;
            var t = new Texture2D(S, S, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
            for (int y = 0; y < S; y++)
                for (int x = 0; x < S; x++)
                {
                    float dx = Mathf.Max(0, Mathf.Max(R - x, x - (S - 1 - R)));
                    float dy = Mathf.Max(0, Mathf.Max(R - y, y - (S - 1 - R)));
                    float d = Mathf.Sqrt(dx * dx + dy * dy);
                    t.SetPixel(x, y, new Color(1, 1, 1, Mathf.Clamp01(R - d + 0.5f)));
                }
            t.Apply();
            return Sprite.Create(t, new Rect(0, 0, S, S), new Vector2(0.5f, 0.5f), 100, 0, SpriteMeshType.FullRect, new Vector4(R, R, R, R));
        }
    }
}
