// Soft-clay lit material with the "curved world" bend (the road drops away and turns with
// distance, like the web game). _CurveY / _CurveX are set globally by the game each frame.
Shader "Kip/Curved"
{
    Properties
    {
        _Color ("Colour", Color) = (1,1,1,1)
        _MainTex ("Texture", 2D) = "white" {}
        _Emission ("Self glow", Range(0,1)) = 0
        _Rim ("Rim light", Range(0,1)) = 0.25
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        LOD 200
        CGPROGRAM
        #pragma surface surf Clay vertex:vert addshadow fullforwardshadows
        #pragma target 3.0

        sampler2D _MainTex;
        fixed4 _Color;
        half _Emission;
        half _Rim;
        float _CurveY;
        float _CurveX;

        struct Input { float2 uv_MainTex; float3 viewDir; };

        void vert (inout appdata_full v)
        {
            float4 w = mul(unity_ObjectToWorld, v.vertex);
            float dz = max(0, w.z - _WorldSpaceCameraPos.z);
            w.y -= _CurveY * dz * dz;
            w.x += _CurveX * dz * dz;
            v.vertex = mul(unity_WorldToObject, w);
        }

        // Wrapped diffuse: soft, toy-like shading that never goes fully dark.
        half4 LightingClay (SurfaceOutput s, half3 lightDir, half atten)
        {
            half ndl = dot(s.Normal, lightDir) * 0.5 + 0.5;
            half4 c;
            c.rgb = s.Albedo * _LightColor0.rgb * (ndl * ndl) * atten;
            c.a = s.Alpha;
            return c;
        }

        void surf (Input IN, inout SurfaceOutput o)
        {
            fixed4 c = tex2D(_MainTex, IN.uv_MainTex) * _Color;
            o.Albedo = c.rgb;
            half rim = 1.0 - saturate(dot(normalize(IN.viewDir), o.Normal));
            o.Emission = c.rgb * _Emission + half3(1.0, 0.8, 0.6) * pow(rim, 3.0) * _Rim;
            o.Alpha = c.a;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
