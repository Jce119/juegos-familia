# Tarde de Juegos

Tres juegos familiares que se abren en el navegador (móvil, tableta u ordenador). Sin instalación, sin servidor y sin dependencias: solo HTML, CSS y JavaScript.

| Carpeta | Juego | Qué es |
|---|---|---|
| `notas/` | **Notas al Vuelo** | Piano con notas que caen. Modo Aprender (la canción espera), modo Ritmo (puntuación y estrellas) y modo Tarjetas para los más pequeños (notas de colores; al acertar suena la frase). Velocidad regulable, cinco melodías de dominio público y piano libre con cambio de octava. |
| `fusion/` | **Mercadillo Fusión** | Puzle de fusionar: saca productos, junta dos iguales, sirve pedidos, sube de nivel y completa un álbum de 24 productos. |
| `rumbo/` | **Rumbo y Fortuna** | Tablero de dado y puertos para 2 a 4 jugadores en el mismo dispositivo, con jugadores automáticos opcionales. |

`index.html` es la portada con los tres.

## Publicar en GitHub Pages

1. Sube el contenido de esta carpeta a la rama `main` del repositorio.
2. En GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. En uno o dos minutos estará en `https://USUARIO.github.io/REPOSITORIO/`.

En el plan gratuito de GitHub, Pages requiere que el repositorio sea público.

## Cómo funciona el guardado

Cada juego guarda en el `localStorage` del navegador: estrellas del piano, partida del mercadillo y partida en curso del tablero. El progreso es de cada dispositivo y navegador; no se comparte entre dispositivos.

## Probar en local

```
python3 -m http.server 8000
```

y abre `http://localhost:8000`.

## Contenido

Juegos originales: nombres, reglas, tablero y gráficos propios (los gráficos son formas CSS y emojis del sistema). Las melodías del piano son tradicionales o de autores fallecidos hace más de un siglo (dominio público) y el sonido se sintetiza en el navegador.
