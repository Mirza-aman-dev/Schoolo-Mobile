import React from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

const VS = `attribute vec2 a_position;
varying vec2 v_texCoord;
void main() {
  v_texCoord = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;

const SHADERS = {
  waves: `precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
varying vec2 v_texCoord;

vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy) );
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1; i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 )) + i.x + vec3(0.0, i1.x, 1.0 ));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m ; m = m*m ;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

void main() {
    vec2 uv = v_texCoord;
    vec2 p = uv * 2.0 - 1.0;
    p.x *= u_resolution.x / u_resolution.y;
    float d = length(p);
    float core = 0.02 / d;
    float noise1 = snoise(p * 2.5 + u_time * 0.2);
    float noise2 = snoise(p * 5.0 - u_time * 0.4);
    float pulse = sin(u_time * 2.0) * 0.5 + 0.5;
    vec3 color1 = vec3(0.31, 0.27, 0.9);
    vec3 color2 = vec3(0.7, 0.3, 1.0);
    vec3 finalColor = mix(color1, color2, noise1);
    finalColor *= (0.5 + 0.5 * noise2);
    float particles = pow(fract(snoise(p * 10.0 + u_time * 0.5) * 10.0), 20.0) * 0.5;
    finalColor += particles * color2;
    finalColor += core * color1 * (1.0 + pulse * 0.3);
    float mask = smoothstep(1.2, 0.2, d);
    gl_FragColor = vec4(finalColor * mask, 1.0);
}`,

  paths: `precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
varying vec2 v_texCoord;

void main() {
    vec2 uv = v_texCoord;
    vec2 center = vec2(0.5);
    float neural = 0.0;
    for(float i = 1.0; i < 5.0; i++) {
        vec2 p = uv * 2.0 - 1.0;
        p.x += sin(u_time * 0.5 * i + p.y * 5.0) * 0.2;
        p.y += cos(u_time * 0.3 * i + p.x * 3.0) * 0.1;
        float line = 1.0 - smoothstep(0.0, 0.02, abs(length(p) - 0.5));
        neural += line * (0.8 / i);
    }
    float pulse = sin(u_time * 2.0) * 0.5 + 0.5;
    vec3 color1 = vec3(0.31, 0.27, 0.9);
    vec3 color2 = vec3(0.5, 0.8, 1.0);
    vec3 finalColor = mix(color1, color2, neural * pulse);
    finalColor *= neural;
    gl_FragColor = vec4(finalColor, finalColor.r * 0.5);
}`,

  sparks: `precision highp float;
uniform float u_time;
uniform vec2 u_resolution;
varying vec2 v_texCoord;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

void main() {
    vec2 uv = v_texCoord;
    vec2 p = uv * 2.0 - 1.0;
    p.x *= u_resolution.x / u_resolution.y;
    float d = length(p);
    float pulse = sin(u_time * 2.0) * 0.5 + 0.5;
    float core = smoothstep(0.4, 0.0, d);
    float sparks = 0.0;
    for(float i = 0.0; i < 8.0; i++) {
        float angle = i * 0.785 + u_time * 0.2;
        vec2 dir = vec2(cos(angle), sin(angle));
        float spark = 1.0 - smoothstep(0.0, 0.02, abs(dot(p, dir.yx * vec2(1.0, -1.0))));
        spark *= smoothstep(0.8, 0.0, d);
        sparks += spark * (0.5 + 0.5 * sin(u_time * 3.0 + i));
    }
    vec3 color1 = vec3(0.31, 0.27, 0.90);
    vec3 color2 = vec3(0.50, 0.80, 1.00);
    vec3 finalColor = mix(color1, color2, pulse);
    finalColor *= (core + sparks * 0.5);
    gl_FragColor = vec4(finalColor, 0.3 * (core + sparks));
}`
};

export default function ShaderBackground({ type = 'waves', style }) {
  const fs = SHADERS[type] || SHADERS.waves;
  
  const htmlContent = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8"/>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"/>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        html, body { width: 100%; height: 100%; overflow: hidden; background: transparent; }
        canvas { display: block; width: 100vw; height: 100vh; }
      </style>
    </head>
    <body>
      <canvas id="glcanvas"></canvas>
      <script>
        (function() {
          const canvas = document.getElementById('glcanvas');
          
          function syncSize() {
            const w = window.innerWidth;
            const h = window.innerHeight;
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
          }
          window.addEventListener('resize', syncSize);
          syncSize();

          const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
          if (!gl) return;

          const vsSource = \`${VS}\`;
          const fsSource = \`${fs}\`;

          function createShader(type, source) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            return shader;
          }

          const program = gl.createProgram();
          gl.attachShader(program, createShader(gl.VERTEX_SHADER, vsSource));
          gl.attachShader(program, createShader(gl.FRAGMENT_SHADER, fsSource));
          gl.linkProgram(program);
          gl.useProgram(program);

          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
          
          const pos = gl.getAttribLocation(program, 'a_position');
          gl.enableVertexAttribArray(pos);
          gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
          
          const uTime = gl.getUniformLocation(program, 'u_time');
          const uRes = gl.getUniformLocation(program, 'u_resolution');
          
          function render(time) {
            gl.viewport(0, 0, canvas.width, canvas.height);
            // Use premultiplied alpha or additive blending for black backgrounds
            gl.clearColor(0,0,0,0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            
            if (uTime) gl.uniform1f(uTime, time * 0.001);
            if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
            
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            requestAnimationFrame(render);
          }
          requestAnimationFrame(render);
        })();
      </script>
    </body>
    </html>
  `;

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <WebView
        source={{ html: htmlContent }}
        style={{ backgroundColor: 'transparent' }}
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        pointerEvents="none"
      />
    </View>
  );
}
