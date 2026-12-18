# Tarde de Juegos

Cinco juegos familiares que se abren en el navegador (móvil, tableta u ordenador). Sin instalación y sin servidor propio: solo HTML, CSS y JavaScript.

| Carpeta | Juego | Qué es |
|---|---|---|
| `notas/` | **Notas al Vuelo** | Piano con notas que caen. Modo Aprender (la canción espera), modo Ritmo (puntuación y estrellas) y modo Tarjetas para los más pequeños (notas de colores; al acertar suena la frase). Velocidad regulable, cinco melodías de dominio público y piano libre con cambio de octava. |
| `fusion/` | **Mercadillo Fusión** | Puzle de fusionar: saca productos, junta dos iguales, sirve pedidos, sube de nivel y completa un álbum de 24 productos. |
| `rumbo/` | **Rumbo y Fortuna** | Tablero de dado y puertos para 2 a 4 jugadores en el mismo dispositivo, con jugadores automáticos opcionales. |
| `oca/` | **La Oca** | El juego de la oca tradicional (63 casillas en espiral) para 2 a 6 jugadores, con fichas de animales. Dos tableros dibujados a mano en vectores: Navidad (el que sale por defecto del 1 de diciembre al 7 de enero) y Viaje. |
| `parchis/` | **Parchís de Animales** | Parchís tradicional para 2 a 6 jugadores con fichas de animales; tablero de cuatro brazos (2-4 jugadores) o de seis (5-6). |

`index.html` es la portada con todos. `sala.js` y `vendor/peerjs.min.js` son lo que permite jugar a la Oca y al Parchís cada uno en su dispositivo.

En La Oca y en el Parchís el dado se lanza arrastrándolo y soltándolo sobre el tablero (o tocándolo). Se puede elegir entre que las fichas avancen solas o moverlas a mano, tocando el tablero o arrastrando la ficha casilla a casilla (opción al preparar la partida y botón de la barra superior). En vertical el tablero ocupa todo el ancho; en apaisado, todo el alto, con jugadores y dado en una columna lateral.

## Jugar cada uno en su dispositivo (La Oca y Parchís)

1. Uno elige **¿Dónde jugáis? → Cada uno en el suyo** y toca **Crear la sala**. Aparece un código de cuatro letras y un enlace para compartir.
2. Los demás abren el enlace o, dentro del juego, tocan **Unirme a una sala** y escriben el código.
3. Cada uno elige su jugador en su dispositivo (se pueden llevar varios desde el mismo). Los que nadie elija se juegan en el dispositivo que creó la sala.
4. Quien creó la sala toca **Empezar la partida**. Cada uno tira el dado en su pantalla y todos ven el mismo tablero.

Si alguien se cae, sus jugadores pasan al dispositivo que creó la sala hasta que vuelva con el mismo enlace; recupera sus jugadores al empezar el turno siguiente. Si se recarga la página de quien creó la sala, la sala se reabre con la partida guardada.

Cómo está hecho: los navegadores se conectan directamente entre sí (WebRTC) con la biblioteca [PeerJS](https://peerjs.com) (licencia MIT, incluida en `vendor/`). El servicio público gratuito de PeerJS solo se usa para que los dispositivos se encuentren; no hay cuentas ni base de datos. Todos ejecutan el mismo juego y solo viajan las decisiones (el dado que sale, la ficha elegida). Límites: depende de que ese servicio esté disponible y de que la red permita un camino directo entre los dispositivos. No hay repetidor (servidor TURN): PeerJS ya no ofrece el suyo, así que con datos móviles, wifi de empresa o redes distintas la conexión puede no establecerse; lo más fiable es que todos estén en la misma wifi de casa. Quien creó la sala tiene que mantener el juego abierto.

## Publicar en GitHub Pages

1. Sube el contenido de esta carpeta a la rama `main` del repositorio.
2. En GitHub: **Settings → Pages → Build and deployment → Deploy from a branch**, rama `main`, carpeta `/ (root)`.
3. En uno o dos minutos estará en `https://USUARIO.github.io/REPOSITORIO/`.

En el plan gratuito de GitHub, Pages requiere que el repositorio sea público.

## Cómo funciona el guardado

Cada juego guarda en el `localStorage` del navegador: estrellas del piano, partida del mercadillo y partida en curso del tablero. El progreso es de cada dispositivo y navegador; no se comparte entre dispositivos. En una sala, la partida la guarda el dispositivo que la creó.

## Probar en local

```
python3 -m http.server 8000
```

y abre `http://localhost:8000`.

## Contenido

Notas al Vuelo, Mercadillo Fusión y Rumbo y Fortuna son juegos originales; La Oca y el Parchís son juegos tradicionales de dominio público con tablero y gráficos propios (dibujos vectoriales propios; las fichas de los jugadores son emojis del sistema). Las melodías del piano son tradicionales o de autores fallecidos hace más de un siglo (dominio público) y el sonido se sintetiza en el navegador.
