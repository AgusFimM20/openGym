# La app de iPhone con SideStore (fork personal)

Esta es la app nativa de openGym con las mejoras del fork, instalada sin App Store y con un Apple ID
gratis. A diferencia de la web app de Safari, tiene la Live Activity en la pantalla de bloqueo y la
alarma del descanso suena aunque la app esté cerrada.

La compila `.github/workflows/sidestore.yml` en una Mac de GitHub cada vez que cambia `frontend/`
en `main`, y la deja en el release `iphone` del fork:

- La app: `https://github.com/AgusFimM20/openGym/releases/download/iphone/openGym.ipa`
- La fuente para SideStore: `https://github.com/AgusFimM20/openGym/releases/download/iphone/sidestore.json`

No incluye la app del Apple Watch, los paquetes de animaciones en alta calidad del App Store ni la
conexión con Garmin. Las animaciones son las de 180 px que trae el repo.

## Primera vez (con la Mac, una sola vez)

En el iPhone:

1. Instalá LocalDevVPN desde el App Store.
2. Activá Ajustes → Privacidad y seguridad → Modo de desarrollador. El iPhone se reinicia; al volver,
   confirmá con "Activar" y tu código.

En la Mac:

3. Descargá iloader desde https://github.com/nab138/iloader/releases (la versión para macOS). No hace
   falta Xcode.
4. Conectá el iPhone por cable, tocá "Confiar" en el iPhone y poné tu código.
5. En iloader, iniciá sesión con tu Apple ID y poné el código de verificación que aparece en el
   iPhone.
6. Elegí "SideStore (Stable)" y esperá "SideStore Installed!". iloader deja el archivo de
   emparejamiento en el iPhone solo.

De nuevo en el iPhone:

7. Ajustes → General → VPN y gestión de dispositivos → tu Apple ID en "Apps de desarrollador" →
   Confiar.
8. Abrí LocalDevVPN y tocá "Connect". Después abrí SideStore, permití red local y notificaciones, y
   en sus ajustes iniciá sesión con tu Apple ID.

## Instalar openGym

Antes de instalarla, pasá tus datos de la web app:

1. En la web app de Safari: Ajustes → Hacer copia → Exportar copia (JSON). Guardá el archivo en
   Archivos.

Después:

2. En Safari, abrí el enlace de la app de arriba (`openGym.ipa`) y guardalo en Archivos.
3. Con LocalDevVPN conectado, en SideStore → Mis apps, tocá + y elegí `openGym.ipa`. Si pregunta por
   las extensiones de la app, conservá OpenGymWidgets: es la que dibuja la Live Activity y los widgets.
4. Abrí openGym e importá la copia: Ajustes → Importar copia.
5. Aceptá las notificaciones cuando las pida. Revisá que estén activadas las Live Activities en
   Ajustes del iPhone → openGym.

Si tu versión de SideStore tiene la pestaña Fuentes, podés agregar la fuente de arriba
(`sidestore.json`) y así las versiones nuevas aparecen como actualización dentro de SideStore. Si no
la tiene, repetí los pasos 2 y 3 con cada versión nueva: se instala encima y no perdés los datos.

## La renovación de cada 7 días

Con un Apple ID gratis, la firma dura 7 días. SideStore muestra la cuenta regresiva al lado de cada
app y la renueva en segundo plano antes de que venza. Para eso necesita internet y LocalDevVPN
conectado. Si se vence, openGym no abre hasta que la renueves desde SideStore (Mis apps → Renovar),
pero los datos siguen ahí mientras no borres la app.

Un Apple ID gratis permite hasta 3 apps instaladas así, contando a SideStore.
