// Golden-hour sky: plum at the top, coral in the middle, warm cream at the horizon, with a soft sun.
Shader "Kip/Sky"
{
    Properties
    {
        _Top ("Top", Color) = (0.42,0.30,0.62,1)
        _Mid ("Middle", Color) = (0.95,0.55,0.55,1)
        _Low ("Horizon", Color) = (1.0,0.86,0.68,1)
        _SunDir ("Sun direction", Vector) = (-0.32,0.1,1,0)
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off
        ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            fixed4 _Top, _Mid, _Low;
            float4 _SunDir;
            struct v2f { float4 pos : SV_POSITION; float3 dir : TEXCOORD0; };
            v2f vert (appdata_base v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.dir = v.vertex.xyz;
                return o;
            }
            fixed4 frag (v2f i) : SV_Target
            {
                float3 d = normalize(i.dir);
                float h = d.y;
                fixed3 c = h > 0.12 ? lerp(_Mid.rgb, _Top.rgb, saturate((h - 0.12) / 0.6)) : lerp(_Low.rgb, _Mid.rgb, saturate((h + 0.05) / 0.17));
                float s = max(dot(d, normalize(_SunDir.xyz)), 0);
                c += fixed3(1.0, 0.85, 0.6) * (pow(s, 300) * 1.5 + pow(s, 12) * 0.25);
                return fixed4(c, 1);
            }
            ENDCG
        }
    }
}
