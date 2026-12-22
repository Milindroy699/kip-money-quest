// Loads the game's .glb models (same files as the web game, textures converted to PNG) with glTFast,
// normalises each one (base on the ground, centred, real-world height), turns it the way the web
// game does, and swaps its materials for the curved clay shader. Copies are made with Spawn().
using System.Collections.Generic;
using System.Threading.Tasks;
using GLTFast;
using UnityEngine;

namespace Kip
{
    public static class Models
    {
        public static readonly Dictionary<string, float> Height = new Dictionary<string, float>
        {
            { "taxi", 1.65f }, { "car", 1.6f }, { "auto", 2.3f }, { "bus", 3.6f }, { "bike", 1.3f }, { "rider", 2.0f },
            { "lamp", 5.6f }, { "signal", 4.6f }, { "planter", 1.3f }, { "chai_cart", 2.7f }, { "kiosk", 3.4f },
            { "tree_flower", 6.5f }, { "tree_palm", 8.5f }, { "tree_street", 7.5f }, { "tree_compact", 5.8f },
            { "bank", 13f }, { "casino", 14f },
        };

        static readonly Dictionary<string, GameObject> templates = new Dictionary<string, GameObject>();
        static readonly Dictionary<string, (float yaw, float? fwd)> turns = new Dictionary<string, (float, float?)>();
        static Transform shelf;

        public static bool Has(string n) => templates.ContainsKey(n);

        public static async Task LoadAll(Shader curved)
        {
            shelf = new GameObject("ModelTemplates").transform;
            shelf.gameObject.SetActive(false);
            Object.DontDestroyOnLoad(shelf.gameObject);
            await LoadManifest();
            var jobs = new List<Task>();
            foreach (var n in Height.Keys) jobs.Add(SafeLoad(n, curved));
            await Task.WhenAll(jobs);
        }

        static string Url(string file)
        {
            string p = System.IO.Path.Combine(Application.streamingAssetsPath, "models", file);
            return p.Contains("://") ? p : "file://" + p;
        }

        static async Task LoadManifest()
        {
            using (var req = UnityEngine.Networking.UnityWebRequest.Get(Url("manifest.json")))
            {
                var op = req.SendWebRequest();
                while (!op.isDone) await Task.Yield();
                if (req.result != UnityEngine.Networking.UnityWebRequest.Result.Success) return;
                // The manifest is {"taxi": {"yaw": 5.585, "fwd": 3.14}, ...}; parse it by hand (JsonUtility can't do maps).
                string json = req.downloadHandler.text;
                foreach (var n in Height.Keys)
                {
                    int i = json.IndexOf("\"" + n + "\"");
                    if (i < 0) continue;
                    int end = json.IndexOf('}', i);
                    string block = json.Substring(i, end - i);
                    float yaw = Num(block, "\"yaw\"") ?? 0;
                    turns[n] = (yaw, Num(block, "\"fwd\""));
                }
            }
        }

        static float? Num(string block, string key)
        {
            int k = block.IndexOf(key);
            if (k < 0) return null;
            int c = block.IndexOf(':', k) + 1;
            int e = c;
            while (e < block.Length && "0123456789.-eE ".IndexOf(block[e]) >= 0) e++;
            return float.TryParse(block.Substring(c, e - c).Trim(), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v) ? v : (float?)null;
        }

        static async Task SafeLoad(string n, Shader curved)
        {
            try { await Load(n, curved); }
            catch (System.Exception e) { Debug.LogWarning($"[models] {n}: {e.Message}"); }
        }

        static async Task Load(string n, Shader curved)
        {
            var gltf = new GltfImport();
            bool ok = await gltf.Load(Url(n + ".glb"));
            if (!ok) { Debug.LogWarning($"[models] couldn't load {n}"); return; }
            var root = new GameObject(n);
            root.transform.SetParent(shelf, false);
            // root (placed by the game) -> pivot (turned) -> inner (centred + scaled) -> model
            var pivot = new GameObject("pivot").transform;
            pivot.SetParent(root.transform, false);
            var inner = new GameObject("inner").transform;
            inner.SetParent(pivot, false);
            ok = await gltf.InstantiateMainSceneAsync(inner);
            if (!ok) { Object.Destroy(root); return; }

            // Clay look + curved world: keep each material's colour and texture, swap the shader.
            foreach (var r in inner.GetComponentsInChildren<Renderer>(true))
            {
                var mats = r.sharedMaterials;
                for (int i = 0; i < mats.Length; i++)
                {
                    var src = mats[i];
                    var m = new Material(curved);
                    if (src != null)
                    {
                        if (src.HasProperty("baseColorTexture")) m.mainTexture = src.GetTexture("baseColorTexture");
                        else if (src.HasProperty("_MainTex")) m.mainTexture = src.mainTexture;
                        if (src.HasProperty("baseColorFactor")) m.color = src.GetColor("baseColorFactor");
                        else if (src.HasProperty("_Color")) m.color = src.color;
                        if (src.name.ToLower().Contains("clay")) m.SetFloat("_Emission", 0.35f);
                    }
                    mats[i] = m;
                }
                r.sharedMaterials = mats;
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.On;
                r.receiveShadows = true;
            }

            // Normalise: base on the ground, centred, scaled to its real height.
            var b = Bounds(inner);
            float k = Height[n] / Mathf.Max(0.001f, b.size.y);
            inner.localScale = Vector3.one * k;
            inner.localPosition = new Vector3(-b.center.x * k, -b.min.y * k, -b.center.z * k);
            templates[n] = root;
        }

        // Bounds in `t`'s local space from the mesh data (renderer bounds are empty while inactive).
        static Bounds Bounds(Transform t)
        {
            var b = new Bounds();
            bool first = true;
            var toLocal = t.worldToLocalMatrix;
            void Add(Mesh mesh, Matrix4x4 m)
            {
                if (mesh == null) return;
                var mb = mesh.bounds;
                for (int i = 0; i < 8; i++)
                {
                    var c = mb.center + Vector3.Scale(mb.extents, new Vector3((i & 1) == 0 ? -1 : 1, (i & 2) == 0 ? -1 : 1, (i & 4) == 0 ? -1 : 1));
                    var p = (toLocal * m).MultiplyPoint3x4(c);
                    if (first) { b = new Bounds(p, Vector3.zero); first = false; }
                    else b.Encapsulate(p);
                }
            }
            foreach (var f in t.GetComponentsInChildren<MeshFilter>(true)) Add(f.sharedMesh, f.transform.localToWorldMatrix);
            foreach (var r in t.GetComponentsInChildren<SkinnedMeshRenderer>(true)) Add(r.sharedMesh, r.transform.localToWorldMatrix);
            return b;
        }

        // The web game is right-handed with the road running to -z; here it runs to +z and glTFast
        // mirrors x on import. Together that makes a Three.js yaw of θ a Unity yaw of 180° − θ.
        static float UnityYaw(float threeYaw) => 180f - threeYaw * Mathf.Rad2Deg;

        /// <summary>A scenery copy, turned the way it was painted (`turn` adds, in radians, like the web game).</summary>
        public static GameObject Spawn(string n, Transform parent, float turn = 0)
        {
            if (!templates.TryGetValue(n, out var t)) return null;
            var g = Object.Instantiate(t, parent, false);
            g.SetActive(true);
            float yaw = turns.TryGetValue(n, out var tw) ? tw.yaw : 0;
            g.transform.GetChild(0).localRotation = Quaternion.Euler(0, UnityYaw(yaw + turn), 0);
            return g;
        }

        /// <summary>A vehicle lined up with the road, its nose pointing down the road (+z here).</summary>
        public static GameObject Vehicle(string n, Transform parent)
        {
            if (!templates.TryGetValue(n, out var t)) return null;
            var g = Object.Instantiate(t, parent, false);
            g.SetActive(true);
            var tw = turns.TryGetValue(n, out var x) ? x : (0f, (float?)null);
            float th = tw.Item2 ?? tw.Item1 + Mathf.PI;
            g.transform.GetChild(0).localRotation = Quaternion.Euler(0, UnityYaw(th), 0);
            return g;
        }
    }
}
