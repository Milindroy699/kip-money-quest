// 3D shop-sign text: depth-tested (hides behind things like any object) and bent with the curved world.
Shader "Kip/Text"
{
    Properties { _MainTex ("Font", 2D) = "white" {} _Color ("Colour", Color) = (1,1,1,1) }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Cull Off ZWrite Off Blend SrcAlpha OneMinusSrcAlpha
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "UnityCG.cginc"
            sampler2D _MainTex; float4 _MainTex_ST; fixed4 _Color; float _CurveY; float _CurveX;
            struct a2v { float4 vertex : POSITION; float2 uv : TEXCOORD0; fixed4 color : COLOR; };
            struct v2f { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; fixed4 color : COLOR; UNITY_FOG_COORDS(1) };
            v2f vert (a2v v)
            {
                v2f o;
                float4 w = mul(unity_ObjectToWorld, v.vertex);
                float dz = max(0, w.z - _WorldSpaceCameraPos.z);
                w.y -= _CurveY * dz * dz; w.x += _CurveX * dz * dz;
                o.pos = mul(UNITY_MATRIX_VP, w);
                o.uv = TRANSFORM_TEX(v.uv, _MainTex);
                o.color = v.color * _Color;
                UNITY_TRANSFER_FOG(o, o.pos);
                return o;
            }
            fixed4 frag (v2f i) : SV_Target
            {
                fixed4 c = i.color;
                c.a *= tex2D(_MainTex, i.uv).a;
                UNITY_APPLY_FOG(i.fogCoord, c);
                return c;
            }
            ENDCG
        }
    }
}
