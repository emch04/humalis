// Un fanion qui flotte, dessiné à la main avec OpenGL ES 3.0 :
//   utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur apple "./natif/Fanion.swift" et sur android "./natif/Fanion.kt"
// Humalis le crée une fois, puis l'appelle à chaque image, sur le fil du dessin de la scène 3d.
import android.opengl.GLES30
import java.nio.ByteBuffer
import java.nio.ByteOrder

class Fanion : Dessin3dHumalis {
    private var programme = 0
    private var vao = 0
    private var n = 0

    private fun preparer() {
        fun etape(genre: Int, source: String): Int {
            val s = GLES30.glCreateShader(genre)
            GLES30.glShaderSource(s, source)
            GLES30.glCompileShader(s)
            return s
        }
        programme = GLES30.glCreateProgram()
        GLES30.glAttachShader(programme, etape(GLES30.GL_VERTEX_SHADER, """#version 300 es
layout(location = 0) in vec2 aPoint;
uniform mat4 uVueProjection;
uniform mat4 uModele;
uniform float uTemps;
uniform float uVent;
out float vClair;
void main() {
  float onde = sin(aPoint.x * 4.0 - uTemps * 6.0) * 0.15 * uVent * aPoint.x;
  vClair = 0.75 + onde;
  gl_Position = uVueProjection * uModele * vec4(aPoint.x, aPoint.y, onde, 1.0);
}"""))
        GLES30.glAttachShader(programme, etape(GLES30.GL_FRAGMENT_SHADER, """#version 300 es
precision mediump float;
in float vClair;
uniform vec3 uCouleur;
out vec4 sortie;
void main() { sortie = vec4(uCouleur * vClair, 1.0); }"""))
        GLES30.glLinkProgram(programme)
        // Un triangle découpé en bandes, la pointe à droite : il ondule avec le temps.
        val points = ArrayList<Float>()
        val bandes = 12
        for (i in 0 until bandes) {
            val a = i.toFloat() / bandes; val b = (i + 1).toFloat() / bandes
            val ha = 0.5f * (1 - a); val hb = 0.5f * (1 - b)
            points.addAll(listOf(a, -ha, b, -hb, a, ha, a, ha, b, -hb, b, hb))
        }
        n = points.size / 2
        val tampon = ByteBuffer.allocateDirect(points.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(points.toFloatArray()); position(0) }
        val v = IntArray(1); GLES30.glGenVertexArrays(1, v, 0); vao = v[0]; GLES30.glBindVertexArray(vao)
        val b = IntArray(1); GLES30.glGenBuffers(1, b, 0); GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[0])
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, points.size * 4, tampon, GLES30.GL_STATIC_DRAW)
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 0, 0)
        GLES30.glBindVertexArray(0)
    }

    override fun dessiner(contexte: Contexte3dHumalis) {
        if (programme == 0) preparer()
        GLES30.glUseProgram(programme)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(programme, "uVueProjection"), 1, false, contexte.vueProjection, 0)
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(programme, "uModele"), 1, false, contexte.modele, 0)
        GLES30.glUniform1f(GLES30.glGetUniformLocation(programme, "uTemps"), contexte.temps.toFloat())
        GLES30.glUniform1f(GLES30.glGetUniformLocation(programme, "uVent"), (contexte.reglages["vent"] ?: 1.0).toFloat())
        GLES30.glUniform3f(GLES30.glGetUniformLocation(programme, "uCouleur"), 0.95f, 0.75f, 0.1f)
        GLES30.glBindVertexArray(vao)
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, n)
        GLES30.glBindVertexArray(0)
    }
}
