// One-click (or command-line) project setup and phone builds for the Beat The Melt prototype.
// Menu: Kip > Set up project / Build Android (APK) / Build iOS (Xcode project).
// Command line: Unity -batchmode -quit -projectPath unity-game -executeMethod Kip.ProtoBuild.BuildAndroid
using System.IO;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace Kip
{
    public static class ProtoBuild
    {
        const string ScenePath = "Assets/Scenes/Main.unity";
        const string AppId = "com.finlit.beatthemelt";

        [MenuItem("Kip/Set up project")]
        public static void Setup()
        {
            // An empty scene: the game builds itself from code at start-up (see Game.cs).
            if (!File.Exists(ScenePath))
            {
                Directory.CreateDirectory("Assets/Scenes");
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                EditorSceneManager.SaveScene(scene, ScenePath);
            }
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };

            PlayerSettings.companyName = "Kip Money Quest";
            PlayerSettings.productName = "Beat The Melt";
            PlayerSettings.bundleVersion = "0.1.0";
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, AppId);
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.iOS, AppId);
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.Portrait;
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.iOS.targetOSVersionString = "15.0";

            // The game uses the classic Input class for swipes: allow both input systems.
            var ps = Unsupported.GetSerializedAssetInterfaceSingleton("PlayerSettings");
            var so = new SerializedObject(ps);
            var input = so.FindProperty("activeInputHandler");
            if (input != null) { input.intValue = 2; so.ApplyModifiedProperties(); }

            // glTFast creates materials from its own shaders at run time: make sure builds keep them.
            AlwaysInclude("glTF/PbrMetallicRoughness", "glTF/PbrSpecularGlossiness", "glTF/Unlit");
            AssetDatabase.SaveAssets();
            Debug.Log("[Kip] Project set up. Press Play, or use Kip > Build.");
        }

        static void AlwaysInclude(params string[] names)
        {
            var gs = AssetDatabase.LoadAssetAtPath<GraphicsSettings>("ProjectSettings/GraphicsSettings.asset");
            if (gs == null) return;
            var so = new SerializedObject(gs);
            var list = so.FindProperty("m_AlwaysIncludedShaders");
            foreach (var n in names)
            {
                var sh = Shader.Find(n);
                if (sh == null) { Debug.LogWarning($"[Kip] shader not found: {n}"); continue; }
                bool has = false;
                for (int i = 0; i < list.arraySize; i++) if (list.GetArrayElementAtIndex(i).objectReferenceValue == sh) has = true;
                if (has) continue;
                list.InsertArrayElementAtIndex(list.arraySize);
                list.GetArrayElementAtIndex(list.arraySize - 1).objectReferenceValue = sh;
            }
            so.ApplyModifiedProperties();
        }

        [MenuItem("Kip/Build Android (APK)")]
        public static void BuildAndroid()
        {
            Setup();
            Directory.CreateDirectory("Builds/Android");
            Report(BuildPipeline.BuildPlayer(new[] { ScenePath }, "Builds/Android/BeatTheMelt.apk", BuildTarget.Android, BuildOptions.None));
        }

        [MenuItem("Kip/Build iOS (Xcode project)")]
        public static void BuildIOS()
        {
            Setup();
            Directory.CreateDirectory("Builds/iOS");
            Report(BuildPipeline.BuildPlayer(new[] { ScenePath }, "Builds/iOS", BuildTarget.iOS, BuildOptions.None));
        }

        static void Report(UnityEditor.Build.Reporting.BuildReport r)
        {
            Debug.Log($"[Kip] Build {r.summary.result}: {r.summary.outputPath} ({r.summary.totalSize / (1024 * 1024)} MB, {r.summary.totalErrors} errors)");
            if (Application.isBatchMode && r.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded) EditorApplication.Exit(1);
        }
    }
}
