<template>
  <button class="panel-toggle" @click="isOpen = !isOpen" :aria-label="isOpen ? 'Cerrar propiedades' : 'Abrir propiedades'">
    {{ isOpen ? '✕' : '⚙' }}
  </button>
  <div v-if="isOpen" class="panel-backdrop" @click="isOpen = false"></div>
  <aside class="panel" :class="{ open: isOpen, pro: isPro }" v-if="mod">
    <div class="rp-top">
    <div class="head">
      <h3>{{ mod.name }}</h3>
      <button class="lock-btn" :class="{ on: mod.locked }" @click="project.toggleLock('modules', mod.id)"
        :title="mod.locked ? 'Bloqueado: tocá para desbloquear' : 'Bloquear (no se mueve, rota, estira ni borra)'"
        :aria-label="mod.locked ? 'Desbloquear' : 'Bloquear'">{{ mod.locked ? '🔒' : '🔓' }}</button>
      <button class="close" @click="project.selectModule(null)" aria-label="Cerrar propiedades">✕</button>
    </div>
    <p v-if="mod.locked" class="lock-note">🔒 Bloqueado: no se puede mover, rotar, cambiar de medida ni borrar.</p>
    <!-- Capas: filtran las secciones del panel (la Interfaz Pro las muestra como pestañas). -->
    <nav class="layers" aria-label="Capas de propiedades">
      <button v-for="l in LAYERS" :key="l.id" class="layer" :class="{ on: layer === l.id }" :aria-pressed="layer === l.id" @click="setLayer(l.id)">{{ l.label }}</button>
    </nav>
    </div>

    <details class="dd" open v-remember-open="'rp-dims'" v-show="layerOn('medidas')" :data-layer="'medidas'">
      <summary><i class="sdot" style="--dot: #3b82f6" aria-hidden="true"></i>{{ mod.isWall ? 'Pared' : 'Dimensiones y rotación' }}</summary>
      <template v-for="f in paramFields" :key="f.key">
        <label>
          {{ f.key === 'width' && roomWall ? 'Largo interno (mm)' : f.label }}
          <input type="number" inputmode="numeric" :min="f.min" :max="f.max" step="1" :disabled="mod.locked"
            :value="f.key === 'width' && roomWall ? project.wallInnerLength(mod) : mod.parameters[f.key]" @change="onParam(f, $event)" />
        </label>
        <div v-if="f.key === 'thickness'" class="gap-presets">
          <button v-for="t in [15, 18, 25]" :key="t" type="button" :class="{ on: mod.parameters.thickness === t }" :disabled="mod.locked"
            @click="setModuleThickness(t)">{{ t }} mm</button>
        </div>
        <small v-if="f.key === 'thickness' && thicknessMsg" class="hint-inline">{{ thicknessMsg }}</small>
      </template>
      <label v-if="!mod.isWall">
        Altura desde el piso (mm)
        <input type="number" inputmode="numeric" min="0" max="4000" step="10" :disabled="mod.locked"
          :value="Math.round(mod.transform.y || 0)"
          @change="project.moveModule(mod.id, mod.transform.x, clamp(+$event.target.value || 0, 0, 4000), mod.transform.z)" />
      </label>
      <div class="rot-row" v-for="ax in ['x', 'y', 'z']" :key="ax">
        <span class="rot-label">Rot {{ ax.toUpperCase() }}</span>
        <button class="rot" @click="project.rotateSelected(ax, 45)">+45</button>
        <button class="rot" @click="project.rotateSelected(ax, 90)">+90</button>
        <button class="rot" @click="project.rotateSelected(ax, 180)">180</button>
        <input class="rot-free" type="number" step="1" title="Grados (modo libre)"
          :value="mod.transform[`rotation_${ax}`] || 0"
          @change="project.setRotationSelected(ax, +$event.target.value)" />
      </div>
      <template v-if="isSingle && !mod.isWall">
        <label>
          Corte extremo inferior (°)
          <input type="number" min="5" max="175" step="1"
            :value="mod.structure.cut_angle_start ?? 90"
            @change="project.updateSelectedStructure({ cut_angle_start: clamp(+$event.target.value, 5, 175) })" />
        </label>
        <label>
          Corte extremo superior (°)
          <input type="number" min="5" max="175" step="1"
            :value="mod.structure.cut_angle_end ?? 90"
            @change="project.updateSelectedStructure({ cut_angle_end: clamp(+$event.target.value, 5, 175) })" />
        </label>
        <p class="cut-info">90° = corte recto. 45° = bisel clásico para unir esquinas (ej. dos piezas a 45° forman una esquina a 90°, como un marco).</p>
      </template>
    </details>

    <details class="dd" v-if="isPlinth" open v-remember-open="'rp-plinth'" v-show="layerOn('estructura')" :data-layer="'estructura'">
      <summary><i class="sdot" style="--dot: #78716c" aria-hidden="true"></i>Zócalo</summary>
      <label>
        Listones intermedios
        <input type="number" min="0" max="20" step="1" :value="mod.structure.plinth_frame.slats ?? 2"
          @change="project.updateSelectedStructure({ plinth_frame: { ...mod.structure.plinth_frame, slats: clamp(+$event.target.value, 0, 20) } })" />
      </label>
      <label class="chk">
        <input type="checkbox" :checked="mod.structure.plinth_frame.back !== false"
          @change="project.updateSelectedStructure({ plinth_frame: { ...mod.structure.plinth_frame, back: $event.target.checked } })" />
        Con fondo (tabla trasera)
      </label>
      <p class="tip">Alto = altura del zócalo (ej. 100 mm). Ancho = largo. Profundidad = fondo total. Al poner un mueble encima se apoya solo sobre el zócalo.</p>
    </details>

    <details class="dd" v-if="isIsland" open v-remember-open="'rp-island'" v-show="layerOn('estructura')" :data-layer="'estructura'">
      <summary><i class="sdot" style="--dot: #0ea5e9" aria-hidden="true"></i>Isla</summary>
      <label>
        Base
        <select :value="islandCfg.base" @change="setIsland({ base: $event.target.value })">
          <option value="cabinet">Mueble (cajones / puertas)</option>
          <option value="iron">Estructura de hierro</option>
          <option value="waterfall">Cascada (laterales de mesada)</option>
        </select>
      </label>
      <label>
        Mesada
        <select :value="islandCfg.top" @change="setIsland({ top: $event.target.value })">
          <option value="granite">Granito / piedra</option>
          <option value="board">Placa (melamina / MDF)</option>
        </select>
      </label>
      <template v-if="islandCfg.top === 'granite'">
        <label>
          Espesor del granito (mm)
          <input type="number" min="10" max="60" step="1" :value="islandCfg.top_thickness"
            @change="setIsland({ top_thickness: clamp(+$event.target.value, 10, 60) })" />
        </label>
        <label class="color-row">
          Color del granito
          <span class="color-inputs">
            <input type="color" :value="islandCfg.top_color" @input="setIsland({ top_color: $event.target.value })" />
          </span>
        </label>
      </template>
      <label>
        Esquinas redondeadas (radio mm, 0 = rectas)
        <input type="number" min="0" max="600" step="10" :value="islandCfg.corner_radius"
          @change="setIsland({ corner_radius: clamp(+$event.target.value, 0, 600) })" />
      </label>
      <label>
        Vuelo de la mesada al frente y lados (mm)
        <input type="number" min="0" max="100" step="5" :value="islandCfg.lip"
          @change="setIsland({ lip: clamp(+$event.target.value, 0, 100) })" />
      </label>
      <label>
        Voladizo para asientos, atrás (mm, 0 = sin)
        <input type="number" min="0" max="600" step="10" :value="islandCfg.overhang"
          @change="setIsland({ overhang: clamp(+$event.target.value, 0, 600) })" />
      </label>
      <label class="chk">
        <input type="checkbox" :checked="islandCfg.seats.enabled" @change="setIsland({ seats: { ...islandCfg.seats, enabled: $event.target.checked } })" />
        Con asientos (banquetas)
      </label>
      <label v-if="islandCfg.seats.enabled">
        Cantidad de banquetas (0 = automático)
        <input type="number" min="0" max="10" step="1" :value="islandCfg.seats.count"
          @change="setIsland({ seats: { ...islandCfg.seats, count: clamp(+$event.target.value, 0, 10) } })" />
      </label>
      <template v-if="islandCfg.base === 'cabinet'">
        <label class="chk">
          <input type="checkbox" :checked="islandCfg.plinth.enabled" @change="setIsland({ plinth: { ...islandCfg.plinth, enabled: $event.target.checked } })" />
          Con zócalo
        </label>
        <template v-if="islandCfg.plinth.enabled">
          <label>
            Alto del zócalo (mm)
            <input type="number" min="50" max="200" step="5" :value="islandCfg.plinth.height"
              @change="setIsland({ plinth: { ...islandCfg.plinth, height: clamp(+$event.target.value, 50, 200) } })" />
          </label>
          <label>
            Retiro del zócalo (mm)
            <input type="number" min="0" max="150" step="5" :value="islandCfg.plinth.setback"
              @change="setIsland({ plinth: { ...islandCfg.plinth, setback: clamp(+$event.target.value, 0, 150) } })" />
          </label>
        </template>
        <label class="chk">
          <input type="checkbox" :checked="islandCfg.back_panel" @change="setIsland({ back_panel: $event.target.checked })" />
          Panel de cierre del lado de los asientos
        </label>
      </template>
      <template v-if="islandCfg.base === 'iron'">
        <label>
          Caño cuadrado (mm)
          <input type="number" min="20" max="100" step="5" :value="islandCfg.iron_size"
            @change="setIsland({ iron_size: clamp(+$event.target.value, 20, 100) })" />
        </label>
        <label class="chk">
          <input type="checkbox" :checked="islandCfg.lower_shelf" @change="setIsland({ lower_shelf: $event.target.checked })" />
          Estante inferior
        </label>
      </template>
      <label class="chk">
        <input type="checkbox" :checked="islandCfg.cooktop.enabled" @change="setIsland({ cooktop: { ...islandCfg.cooktop, enabled: $event.target.checked } })" />
        Con anafe integrado
      </label>
      <template v-if="islandCfg.cooktop.enabled">
        <label>
          Calado del anafe: ancho × prof. (mm)
          <span class="dim-pair">
            <input type="number" min="300" max="1000" step="5" :value="islandCfg.cooktop.width"
              @change="setIsland({ cooktop: { ...islandCfg.cooktop, width: clamp(+$event.target.value, 300, 1000) } })" />
            <input type="number" min="300" max="700" step="5" :value="islandCfg.cooktop.depth"
              @change="setIsland({ cooktop: { ...islandCfg.cooktop, depth: clamp(+$event.target.value, 300, 700) } })" />
          </span>
        </label>
        <label>
          Corrimiento desde el centro (mm, − izquierda / + derecha)
          <input type="number" step="10" :value="islandCfg.cooktop.offset"
            @change="setIsland({ cooktop: { ...islandCfg.cooktop, offset: +$event.target.value || 0 } })" />
        </label>
      </template>
      <label class="chk">
        <input type="checkbox" :checked="islandCfg.bar.enabled" @change="setIsland({ bar: { ...islandCfg.bar, enabled: $event.target.checked } })" />
        Barra a doble altura
      </label>
      <template v-if="islandCfg.bar.enabled">
        <label>
          Altura de la barra (mm)
          <input type="number" min="1000" max="1300" step="10" :value="islandCfg.bar.height"
            @change="setIsland({ bar: { ...islandCfg.bar, height: clamp(+$event.target.value, 1000, 1300) } })" />
        </label>
        <label>
          Profundidad de la barra (mm)
          <input type="number" min="200" max="600" step="10" :value="islandCfg.bar.depth"
            @change="setIsland({ bar: { ...islandCfg.bar, depth: clamp(+$event.target.value, 200, 600) } })" />
        </label>
      </template>
      <p class="tip">Alto = altura hasta la mesada. Profundidad = mesada completa (con el voladizo).{{ islandCfg.base === 'cabinet' ? ' Cajones, puertas y estantes del mueble: en "Estructura".' : '' }}</p>
    </details>

    <details class="dd" v-if="!isSingle && !isTable" open v-remember-open="'rp-structure'" v-show="layerOn('estructura')" :data-layer="'estructura'">
      <summary><i class="sdot" style="--dot: #8b5cf6" aria-hidden="true"></i>Estructura</summary>
      <template v-if="(!isCorner || (mod.structure.corner?.type !== 'diamond' && mod.structure.mount !== 'wall')) && !isIsland && !mod.isWall && !isDesk && !isSingle && !isTable">
        <label>
          Arriba
          <select :value="hasTopRails ? 'rails' : 'panel'" @change="project.updateSelectedStructure({ top: $event.target.value === 'rails' ? 'rails' : (isCorner ? 'panel' : undefined) })">
            <option value="panel">Tapa completa</option>
            <option value="rails">Fajas adelante y atrás (para mesada o bacha)</option>
          </select>
        </label>
        <template v-if="hasTopRails">
          <label>
            Faja delantera
            <select :value="topRailsOf(mod.structure)?.front || 'vertical'" @change="project.updateSelectedStructure({ top_rails: { ...(mod.structure.top_rails || {}), front: $event.target.value } })">
              <option value="horizontal">Horizontal (acostada)</option>
              <option value="vertical">Vertical (parada)</option>
            </select>
          </label>
          <label>
            Ancho de las fajas (mm)
            <input type="number" min="50" max="200" step="5" :value="mod.structure.top_rails?.width ?? 100"
              @change="project.updateSelectedStructure({ top_rails: { ...(mod.structure.top_rails || {}), width: clamp(Math.round(+$event.target.value), 50, 200) } })" />
          </label>
          <p class="dh-note">Sin tapa: la mesada (o la bacha) va encima y se atornilla a las fajas desde abajo.</p>
        </template>
      </template>
      <template v-if="!isCorner && !isIsland && !mod.isWall && !isDesk && !isSingle && !isTable">
        <label v-if="mod.structure.mount !== 'wall'" class="check-row" title="El mueble se apoya en patas regulables (sin zócalo de placa). La altura del mueble incluye las patas.">
          <input type="checkbox" :checked="!!mod.structure.legs?.enabled" @change="setAdjLegs($event.target.checked)" />
          Patas regulables
        </label>
        <label v-if="mod.structure.legs?.enabled">
          Alto de las patas (mm)
          <input type="number" min="50" max="200" step="10" :value="mod.structure.legs.height ?? 100" @change="setAdjLegs(true, clamp(Math.round(+$event.target.value), 50, 200))" />
        </label>
        <p v-if="mod.structure.legs?.enabled" class="dh-note">La altura del mueble incluye las patas: el cuerpo queda {{ mod.parameters.height - (mod.structure.legs.height ?? 100) }}mm.</p>
        <label class="check-row" title="Como en los placares: el cuerpo apoya en un zócalo interno y los laterales bajan hasta el piso tapándolo.">
          <input type="checkbox" :checked="!!plinthCfg" @change="setPlinth({ enabled: $event.target.checked })" />
          Zócalo interno (laterales hasta el piso)
        </label>
        <template v-if="plinthCfg">
          <label>Alto del zócalo (mm)
            <input type="number" min="40" max="250" step="5" :value="plinthCfg.height" @change="setPlinth({ height: clamp(+$event.target.value, 40, 250) })" />
          </label>
          <label>Adentro del frente (mm)
            <input type="number" min="0" max="150" step="5" :value="plinthCfg.setback" @change="setPlinth({ setback: clamp(+$event.target.value, 0, 150) })" />
          </label>
          <label title="Vacío = automático (uno cada ~60 cm)">Travesaños del zócalo
            <input type="number" min="0" max="12" step="1" :value="plinthCfg.slats ?? ''" :placeholder="`auto (${autoSlats})`"
              @change="setPlinth({ slats: $event.target.value === '' ? null : clamp(Math.round(+$event.target.value), 0, 12) })" />
          </label>
        </template>
      </template>
      <template v-if="isCorner">
        <label>
          Tipo de esquinero
          <select :value="mod.structure.corner.type || 'L'" @change="setCorner({ type: $event.target.value })">
            <option value="L">En L (90°)</option>
            <option value="diamond">Diamante (45°)</option>
          </select>
        </label>
        <label>
          Lado de la esquina
          <select :value="mod.structure.corner.side || 'right'" @change="setCorner({ side: $event.target.value })">
            <option value="right">Derecha</option>
            <option value="left">Izquierda</option>
          </select>
        </label>
        <label>
          Brazo B del esquinero (mm)
          <input type="number" min="400" max="2000" step="10" :value="mod.structure.corner.arm"
            @change="setCorner({ arm: clamp(+$event.target.value, 400, 2000) })" />
        </label>
        <label>
          Puertas
          <select :value="cornerCfg.doors" @change="setCornerDoors($event.target.value)">
            <template v-if="mod.structure.corner.type === 'diamond'">
              <option value="two">Con puerta diagonal</option>
              <option value="none">Sin puerta (abierto)</option>
            </template>
            <template v-else>
              <option value="two">Dos puertas (una por brazo)</option>
              <option value="joined">Puerta en L con doble bisagra (hojas unidas)</option>
              <option value="one_a">Una puerta + frente fijo</option>
              <option value="none">Sin puertas (abierto)</option>
            </template>
          </select>
        </label>
        <template v-if="mod.structure.corner.type === 'diamond' && cornerCfg.doors !== 'none'">
          <p class="apply-label">Separadores (listón por fuera, para que la puerta abra sin chocar)</p>
          <label class="chk">
            <input type="checkbox" :checked="fillerOn('A')" @change="setFiller('A', $event.target.checked)" />
            Separador lado A
          </label>
          <label class="chk">
            <input type="checkbox" :checked="fillerOn('B')" @change="setFiller('B', $event.target.checked)" />
            Separador lado B
          </label>
          <template v-if="fillerOn('A') || fillerOn('B')">
            <div class="gap-presets" role="group" aria-label="Cara del separador al frente">
              <button type="button" :class="{ on: mod.structure.corner.filler_face !== 'narrow' }" @click="setCorner({ filler_face: 'wide' })">Cara ancha al frente</button>
              <button type="button" :class="{ on: mod.structure.corner.filler_face === 'narrow' }" @click="setCorner({ filler_face: 'narrow' })">De canto ({{ mod.parameters.thickness }} mm)</button>
            </div>
            <label>
              Ancho del listón (mm)
              <input type="number" min="20" max="150" step="5" :value="mod.structure.corner.filler_width || 50"
                @change="setCorner({ filler_width: clamp(+$event.target.value, 20, 150) })" />
            </label>
          </template>
        </template>
        <template v-if="cornerCfg.doors !== 'none'">
          <label>
            Montaje de las puertas
            <select :value="cornerCfg.door_mount" @change="setCornerMount($event.target.value)">
              <option value="inside">Embutidas (entre los laterales)</option>
              <option value="outside">Sobrepuestas (tapan los cantos)</option>
            </select>
          </label>
          <label>
            Tipo de bisagra
            <select :value="cornerCfg.hinge_type" @change="setCorner({ hinge_type: $event.target.value })">
              <option value="standard">Común 110° (cazoleta 35 mm)</option>
              <option value="wide160">Gran apertura 160° (codo curvo)</option>
            </select>
          </label>
          <label v-if="cornerCfg.doors !== 'joined'">
            Bisagra {{ mod.structure.corner.type === 'diamond' ? 'de la puerta' : 'puerta A' }}
            <select :value="cornerCfg.hinge_a" @change="setCorner({ hinge_a: $event.target.value })">
              <option value="end">En el lateral del extremo</option>
              <option value="corner">Del lado de la esquina</option>
            </select>
          </label>
          <label v-if="mod.structure.corner.type !== 'diamond' && cornerCfg.doors === 'two'">
            Bisagra puerta B
            <select :value="cornerCfg.hinge_b" @change="setCorner({ hinge_b: $event.target.value })">
              <option value="end">En el lateral del extremo</option>
              <option value="corner">Del lado de la esquina</option>
            </select>
          </label>
          <p v-if="cornerCfg.door_mount === 'inside'" class="tip">Con puertas embutidas los estantes se retiran del frente para que las puertas cierren.</p>
        </template>
      </template>
      <label>
        Estantes{{ isCorner ? ' (corte en L)' : '' }}
        <input type="number" inputmode="numeric" min="0" max="10" step="1"
          :value="mod.structure.shelves" :disabled="!!mod.structure.space_tree"
          @change="project.updateSelectedStructure({ shelves: clamp(+$event.target.value, 0, 10) })" />
      </label>
      <p v-if="mod.structure.space_tree" class="cut-info">
        Personalizado — tocá un espacio vacío en el visor 3D para agregar o editar estantes/divisores.
      </p>
      <template v-if="!isCorner">
        <label v-if="compType !== 'open'">
          {{ compType === 'doors' ? 'Puertas' : compType === 'sliding_doors' ? 'Hojas corredizas' : 'Cajones' }}
          <input type="number" inputmode="numeric" :min="compType === 'sliding_doors' ? 2 : 1" :max="compType === 'sliding_doors' ? 3 : 6" step="1"
            :value="mod.structure.compartment.count"
            @change="project.updateSelectedStructure({ compartment: { count: clamp(+$event.target.value, compType === 'sliding_doors' ? 2 : 1, compType === 'sliding_doors' ? 3 : 6) } })" />
        </label>
        <button v-if="compType === 'doors' || compType === 'sliding_doors'" type="button" class="add"
          title="Las puertas quedan igual que ahora, pero editables con todas las opciones"
          @click="project.useSpaceDoors(mod.id)">Editar puertas con todas las opciones</button>
        <label v-if="compType === 'doors'">
          Bisagra
          <select :value="mod.structure.door_hinge || 'left'"
            @change="project.updateSelectedStructure({ door_hinge: $event.target.value })">
            <template v-if="mod.structure.compartment.count === 1">
              <option value="left">Izquierda (abre hacia la derecha)</option>
              <option value="right">Derecha (abre hacia la izquierda)</option>
            </template>
            <option v-else value="left">A los costados (abren hacia afuera)</option>
            <option value="top">Arriba: abatible (se levanta desde abajo)</option>
            <option value="bottom">Abajo: rebatible (cae hacia adelante)</option>
          </select>
        </label>
        <div v-if="hingedDoor" class="hinge-box">
          <span class="front-all-title">Bisagras de cazoleta</span>
          <label>
            Tipo
            <select :value="hingeCfg.type" @change="setHinge({ type: $event.target.value })">
              <option value="auto">Automático: {{ HINGE_TYPES[hingedDoor.hinges.type].short }}</option>
              <option v-for="(t, k) in HINGE_TYPES" :key="k" :value="k">{{ t.label }}</option>
            </select>
          </label>
          <div class="hinge-row">
            <label>Cazoleta
              <select :value="hingeCfg.cup" @change="setHinge({ cup: +$event.target.value })">
                <option :value="35">Ø 35 mm</option>
                <option :value="26">Ø 26 mm (puertas finas)</option>
              </select>
            </label>
            <label>Profundidad (mm)
              <input type="number" min="8" max="15" step="0.5" :value="hingeCfg.depth" @change="setHinge({ depth: +$event.target.value })" />
            </label>
          </div>
          <div class="hinge-row">
            <label title="Del canto de la puerta al borde de la cazoleta (3 a 6 mm)">Del canto (mm)
              <input type="number" min="2" max="8" step="0.5" :value="hingeCfg.k" @change="setHinge({ k: +$event.target.value })" />
            </label>
            <label title="De la punta de la puerta (arriba/abajo) al centro de la primera y última cazoleta">De la punta (mm)
              <input type="number" min="40" max="300" step="1" :value="hingeCfg.offset" @change="setHinge({ offset: +$event.target.value })" />
            </label>
          </div>
          <label>
            Cantidad por puerta
            <select :value="hingeCfg.count" @change="setHinge({ count: $event.target.value === 'auto' ? 'auto' : +$event.target.value })">
              <option value="auto">Automática según el alto ({{ hingedDoor.hinges.positions.length }})</option>
              <option v-for="c in [2, 3, 4, 5, 6]" :key="c" :value="c">{{ c }}</option>
            </select>
          </label>
          <div class="hinge-pos">
            <span class="hp-title">Posición de cada bisagra (mm {{ hingedDoor.hinges.along === 'height' ? 'desde abajo' : 'desde la izquierda' }} de la puerta)</span>
            <div v-for="(pos, i) in hingedDoor.hinges.positions" :key="i" class="hp-row">
              <span class="hp-n">{{ i + 1 }}</span>
              <button type="button" class="hp-btn" :aria-label="`Bajar bisagra ${i + 1}`" @click="moveHinge(i, -10)">▼</button>
              <input type="number" step="1" :value="pos" :aria-label="`Posición de la bisagra ${i + 1}`" @change="setHingePos(i, +$event.target.value)" />
              <button type="button" class="hp-btn" :aria-label="`Subir bisagra ${i + 1}`" @click="moveHinge(i, 10)">▲</button>
              <button v-if="hingedDoor.hinges.positions.length > 2" type="button" class="hp-btn x" :aria-label="`Quitar bisagra ${i + 1}`" @click="removeHinge(i)">×</button>
            </div>
            <div class="hp-acts">
              <button type="button" class="hp-btn wide" @click="addHinge">+ Bisagra</button>
              <button v-if="hingedDoor.hinges.custom" type="button" class="hp-btn wide" @click="setHinge({ positions: null })">Volver a automáticas</button>
            </div>
          </div>
          <small class="hint-inline">
            Centro de la cazoleta a {{ hingedDoor.hinges.centerFromEdge }} mm del canto; a {{ hingedDoor.hinges.positions.join(' · ') }} mm
            {{ hingedDoor.hinges.along === 'height' ? 'desde abajo' : 'desde la izquierda' }} de la puerta. Placa en el lateral a {{ hingeCfg.plate_setback }} mm del frente,
            tornillos a {{ hingeCfg.plate_spacing }} mm. Sale en el plano de la pieza y en el armado.
          </small>
        </div>
        <template v-if="compType === 'sliding_doors'">
          <label>
            Riel superior
            <select :value="mod.structure.slide_rail || 'standard'"
              @change="project.updateSelectedStructure({ slide_rail: $event.target.value })">
              <option value="standard">Estándar (sin freno)</option>
              <option value="brake">Con freno (cierre suave)</option>
            </select>
          </label>
          <label v-for="f in SLIDE_FIELDS" :key="f.key" :title="f.hint">
            {{ f.label }}
            <input type="number" :min="f.min" :max="f.max" step="1" :value="mod.structure[f.key] ?? f.def"
              @change="project.updateSelectedStructure({ [f.key]: clamp(Math.round(+$event.target.value), f.min, f.max) })" />
          </label>
        </template>
        <template v-if="isDesk">
          <label>
            Tapa del escritorio
            <select :value="mod.structure.top_mount || 'inside'"
              @change="project.updateSelectedStructure({ top_mount: $event.target.value })">
              <option value="inside">Entre laterales (interna)</option>
              <option value="outside">Sobre el mueble (largo total)</option>
            </select>
          </label>
          <label>
            Faja trasera (% de la altura, 0 = sin faja)
            <input type="number" min="0" max="60" step="5"
              :value="Math.round((mod.structure.faja ?? 0.4) * 100)"
              @change="project.updateSelectedStructure({ faja: clamp(+$event.target.value, 0, 60) / 100 })" />
          </label>
          <div v-if="(mod.structure.faja ?? 0.4) > 0" class="field">
            <label>
              Faja: separación del canto trasero (mm)
              <input type="number" min="0" :max="mod.parameters.depth - mod.parameters.thickness" step="1"
                :value="Math.round(fajaSetbackMm)"
                @change="project.updateSelectedStructure({ faja_setback: clamp(Math.round(+$event.target.value), 0, mod.parameters.depth - mod.parameters.thickness) })" />
            </label>
            <div class="gap-presets">
              <button v-for="g in [15, 30, 50]" :key="g" type="button" :class="{ on: Math.round(fajaSetbackMm) === g }"
                @click="project.updateSelectedStructure({ faja_setback: g })">{{ g }}mm</button>
            </div>
          </div>
          <div v-if="mod.structure.top_mount === 'outside'" class="field">
            <label>
              Patas: entrada desde el borde de la tapa (mm)
              <input type="number" min="0" step="1" :value="mod.structure.leg_inset || 0"
                @change="project.updateSelectedStructure({ leg_inset: clamp(Math.round(+$event.target.value), 0, Math.floor(mod.parameters.width / 2 - mod.parameters.thickness - 100)) })" />
            </label>
            <div class="gap-presets">
              <button v-for="g in [0, 15, 18, 30]" :key="g" type="button" :class="{ on: (mod.structure.leg_inset || 0) === g }"
                @click="project.updateSelectedStructure({ leg_inset: g })">{{ g }}mm</button>
            </div>
          </div>
          <!-- Cajonera: ninguna, a un lado o a los dos; con cajones o estantes abiertos -->
          <label>
            Cajonera
            <select :value="mod.structure.pedestal ? mod.structure.pedestal.side : ''" @change="setDeskPedestal($event.target.value)">
              <option value="">Sin cajonera</option>
              <option value="left">A la izquierda</option>
              <option value="right">A la derecha</option>
              <option value="both">A los dos lados</option>
            </select>
          </label>
          <template v-if="mod.structure.pedestal">
            <div class="gap-presets" role="group" aria-label="Tipo de cajonera">
              <button type="button" :class="{ on: mod.structure.pedestal.kind !== 'shelves' }" @click="setPedestal({ kind: 'drawers' })">Cajones</button>
              <button type="button" :class="{ on: mod.structure.pedestal.kind === 'shelves' }" @click="setPedestal({ kind: 'shelves' })">Estantes abiertos</button>
            </div>
            <label v-if="mod.structure.pedestal.kind === 'shelves'">
              Estantes por lado
              <input type="number" min="1" max="6" step="1" :value="mod.structure.pedestal.shelves || 2"
                @change="setPedestal({ shelves: clamp(+$event.target.value, 1, 6) })" />
            </label>
            <label v-else>
              Cajones por lado
              <input type="number" min="1" max="5" step="1" :value="mod.structure.pedestal.drawers || 3"
                @change="setPedestal({ drawers: clamp(+$event.target.value, 1, 5) })" />
            </label>
            <label>
              Ancho de cada cajonera (mm)
              <input type="number" min="250" max="800" step="10" :value="mod.structure.pedestal.width || 400"
                @change="setPedestal({ width: clamp(+$event.target.value, 250, 800) })" />
            </label>
          </template>
          <label class="chk">
            <input type="checkbox" :checked="!!mod.structure.center_drawer"
              @change="project.updateSelectedStructure({ center_drawer: $event.target.checked ? { height: 100 } : null })" />
            Cajón central bajo la tapa
          </label>
          <label v-if="mod.structure.center_drawer">
            Alto del cajón central (mm)
            <input type="number" min="60" max="200" step="5" :value="mod.structure.center_drawer.height || 100"
              @change="project.updateSelectedStructure({ center_drawer: { height: clamp(+$event.target.value, 60, 200) } })" />
          </label>
        </template>
      </template>
    </details>

    <details class="dd" v-if="!isSingle && !isTable && compType !== 'open' && compType !== 'sliding_doors'" open v-remember-open="'rp-fronts'" v-show="layerOn('frentes')" :data-layer="'frentes'">
      <summary><i class="sdot" style="--dot: #f59e0b" aria-hidden="true"></i>Montaje de frentes</summary>
      <label>
        {{ frontKind === 'drawers' ? 'Frente del cajón' : 'Puerta' }}
        <select :value="frontChoice" @change="setFrontChoice($event.target.value)">
          <template v-if="frontKind === 'drawers'">
            <option value="half">Externo a media placa</option>
            <option value="flush">Externo al borde (cubre el lateral)</option>
            <option value="inside">Interno (embutido)</option>
            <option value="custom">Externo personalizado</option>
          </template>
          <template v-else>
            <option value="flush">Al ras — bisagra recta</option>
            <option value="half">Media placa — bisagra curva</option>
            <option value="inside">Embutida — bisagra superacodada</option>
            <option value="custom">Personalizada</option>
          </template>
        </select>
      </label>
      <label v-if="frontCfg.mount === 'outside' && frontCfg.overlay === 'flush'" title="Lo que el frente deja libre en cada lateral: entre dos muebles vecinos quedan el doble y las puertas no se chocan.">
        Holgura en el lateral (mm, por lado)
        <input type="number" step="0.5" min="0" max="10" :value="frontCfg.side_gap ?? 1.5" @change="setFront({ side_gap: clamp(+$event.target.value || 0, 0, 10) })" />
      </label>
      <p v-if="frontCfg.mount === 'outside' && frontCfg.overlay === 'flush'" class="dh-note">Entre este mueble y el de al lado quedan {{ 2 * (frontCfg.side_gap ?? 1.5) }}mm entre puertas.</p>
      <label v-if="frontCfg.mount === 'inside' || frontCfg.overlay === 'custom'">
        Separación del borde (mm)
        <input type="number" step="0.5" min="0" max="20"
          :value="frontCfg.gap ?? 1.5" @change="setFront({ gap: +$event.target.value })" />
      </label>
      <p class="dh-note">{{ FRONT_TIPS[frontChoice] }}</p>
      <div class="front-all">
        <span class="front-all-title">Usar este montaje en todo el proyecto</span>
        <select v-model="frontAllScope" aria-label="En qué frentes">
          <option value="all">Puertas y cajones</option>
          <option value="doors">Solo puertas</option>
          <option value="drawers">Solo cajones</option>
        </select>
        <button type="button" class="add" @click="applyFrontAll">Aplicar a todos los muebles</button>
        <small class="hint-inline">{{ frontAllMsg || 'También lo usan los muebles que agregues después.' }}</small>
      </div>
    </details>

    <details class="dd" v-if="!isSingle && !isTable && !isCorner && !isIsland" open v-remember-open="'rp-back'" v-show="layerOn('estructura')" :data-layer="'estructura'">
      <summary><i class="sdot" style="--dot: #10b981" aria-hidden="true"></i>Fondo del mueble</summary>
      <label>
        Montaje del fondo
        <select :value="mod.structure.back || 'none'" @change="project.updateSelectedStructure({ back: $event.target.value })">
          <option value="none">Sin fondo</option>
          <option value="grooved">Ranurado (embutido)</option>
          <option value="inside">Por dentro (medida interna)</option>
          <option value="outside">Por fuera (clavado)</option>
        </select>
      </label>
      <label v-if="hasBackMode">
        Placa del fondo
        <select :value="mod.structure.back_material_id || ''" @change="setBackBoard($event.target.value)">
          <option value="">MDF Blanco 3mm (por defecto)</option>
          <option v-for="m in bottomBoards" :key="m.code" :value="m.code">{{ m.name }}</option>
        </select>
      </label>
      <p v-if="backPiece" class="dh-note">
        Fondo: {{ backPiece.dimensions.width }} × {{ backPiece.dimensions.height }} mm,
        espesor {{ backPiece.dimensions.depth }} mm (se recalcula solo).
      </p>
      <label v-if="hasBackMode" class="chk">
        <input type="checkbox" :checked="mod.structure.french_cleat?.enabled"
          @change="project.updateSelectedStructure({ french_cleat: { enabled: $event.target.checked, recess: mod.structure.french_cleat?.recess || 15 } })" />
        Anclaje francés
      </label>
      <label v-if="mod.structure.french_cleat?.enabled">
        Profundidad del bolsillo
        <select :value="mod.structure.french_cleat.recess"
          @change="project.updateSelectedStructure({ french_cleat: { ...mod.structure.french_cleat, recess: +$event.target.value } })">
          <option :value="15">15mm</option>
          <option :value="18">18mm</option>
        </select>
      </label>
    </details>

    <details class="dd" v-if="hasDrawers && !isSingle && !isTable && !isCorner" v-remember-open="'rp-drawers'" v-show="layerOn('frentes')" :data-layer="'frentes'">
      <summary><i class="sdot" style="--dot: #f97316" aria-hidden="true"></i>Cajones</summary>
      <template v-if="compType === 'drawers'">
        <label>
          Tipo de cajón
          <select :value="drawerType" @change="setDrawerType($event.target.value)">
            <option value="handle">Con tirador</option>
            <option value="calado">Calado (corte en el frente)</option>
            <option value="push">Push open (sin tirador)</option>
            <option value="bevel">Corte a 45° arriba (sin tirador)</option>
          </select>
        </label>
        <div v-if="mod.structure.drawer_bevel && !mod.structure.drawer_push_open" class="field">
          <label>
            Espacio entre frentes para los dedos (mm)
            <input type="number" min="5" max="80" step="1" :value="mod.structure.drawer_bevel_gap ?? 20"
              @change="project.updateSelectedStructure({ drawer_bevel_gap: clamp(Math.round(+$event.target.value) || 20, 5, 80) })" />
          </label>
          <div class="gap-presets">
            <button v-for="g in [20, 25, 30]" :key="g" type="button"
              :class="{ on: (mod.structure.drawer_bevel_gap ?? 20) === g }"
              @click="project.updateSelectedStructure({ drawer_bevel_gap: g })">{{ g }}mm</button>
          </div>
        </div>
        <div v-if="mod.structure.drawer_bevel && !mod.structure.drawer_push_open" class="field">
          <label>
            Espacio entre la caja y el travesaño (mm)
            <input type="number" min="0" max="60" step="1" :value="mod.structure.drawer_rail_gap ?? 15"
              @change="project.updateSelectedStructure({ drawer_rail_gap: clamp(Math.round(+$event.target.value), 0, 60) })" />
          </label>
          <div class="gap-presets">
            <button v-for="g in [3, 5, 10, 15]" :key="g" type="button" :class="{ on: (mod.structure.drawer_rail_gap ?? 15) === g }"
              @click="project.updateSelectedStructure({ drawer_rail_gap: g })">{{ g }}mm</button>
          </div>
        </div>
        <div v-if="mod.structure.drawer_bevel && !mod.structure.drawer_push_open" class="field">
          <label>
            Travesaño: cuánto baja por detrás del frente (mm)
            <input type="number" min="0" max="80" step="1" :value="mod.structure.drawer_rail_lap ?? 15"
              @change="project.updateSelectedStructure({ drawer_rail_lap: clamp(Math.round(+$event.target.value), 0, 80) })" />
          </label>
          <div class="gap-presets">
            <button v-for="g in [5, 10, 15, 20]" :key="g" type="button" :class="{ on: (mod.structure.drawer_rail_lap ?? 15) === g }"
              @click="project.updateSelectedStructure({ drawer_rail_lap: g })">{{ g }}mm</button>
          </div>
        </div>
        <div v-if="mod.structure.drawer_bevel && !mod.structure.drawer_push_open" class="field">
          <label>
            Frente de arriba: cuánto tapa el travesaño (mm)
            <input type="number" min="0" max="30" step="1" :value="mod.structure.drawer_rail_top_lap ?? 3"
              @change="project.updateSelectedStructure({ drawer_rail_top_lap: clamp(Math.round(+$event.target.value), 0, 30) })" />
          </label>
          <div class="gap-presets">
            <button v-for="g in [3, 5, 8, 10]" :key="g" type="button" :class="{ on: (mod.structure.drawer_rail_top_lap ?? 3) === g }"
              @click="project.updateSelectedStructure({ drawer_rail_top_lap: g })">{{ g }}mm</button>
          </div>
        </div>
        <p v-if="mod.structure.drawer_bevel && !mod.structure.drawer_push_open" class="dh-note">Detrás de cada separación va un travesaño entre los laterales. Baja esa medida por debajo de la parte baja del corte a 45° (no de la punta) y el frente de arriba lo tapa por delante {{ mod.structure.drawer_rail_top_lap ?? 3 }}mm, para que no se vea la luz.</p>
        <div class="field">
          <label>
            Cajón de abajo: distancia a la base (mm)
            <input type="number" min="0" max="300" step="1" :placeholder="mod.structure.drawer_first_gap === 'auto' ? 'Automática' : '18'"
              :value="mod.structure.drawer_first_gap === 'auto' ? '' : (mod.structure.drawer_first_gap ?? 18)"
              @change="project.updateSelectedStructure({ drawer_first_gap: $event.target.value === '' ? 'auto' : clamp(Math.round(+$event.target.value), 0, 300) })" />
          </label>
          <div class="gap-presets">
            <button type="button" :class="{ on: mod.structure.drawer_first_gap === 'auto' }"
              @click="project.updateSelectedStructure({ drawer_first_gap: 'auto' })">Auto</button>
            <button v-for="g in [15, 18, 36]" :key="g" type="button" :class="{ on: (mod.structure.drawer_first_gap ?? 18) === g }"
              @click="project.updateSelectedStructure({ drawer_first_gap: g })">{{ g }}mm</button>
          </div>
          <span class="dh-note">Desde la cara de arriba de la base hasta abajo de la caja: usá el ancho de un retazo como taco para montar la guía.</span>
        </div>
        <label class="chk">
          <input type="checkbox" :checked="!!mod.structure.drawer_cutlery"
            @change="project.updateSelectedStructure({ drawer_cutlery: $event.target.checked })" />
          Cubertero interno (cajón de arriba)
        </label>
        <div v-if="drawerOpenList.length" class="drawer-heights">
          <span class="dh-title">Apertura (vista previa, por partes)</span>
          <div class="gap-presets">
            <button type="button" @click="project.toggleAllDrawers(mod.id, true)">Abrir todos al 100%</button>
            <button type="button" @click="project.toggleAllDrawers(mod.id, false)">Cerrar todos</button>
          </div>
          <span v-if="mod.structure.drawer_cutlery" class="dh-note">El cubertero es un cajón independiente (guías propias al cuerpo, holgura 12/13 mm) que va encima del cajón de arriba y se tapa con su mismo frente. Se abre después de abrir ese cajón y nunca más que él.</span>
          <div v-for="o in drawerOpenList" :key="o.key" class="dh-row">
            <span :class="{ 'dh-sub': o.tray }">{{ o.label }}</span>
            <input type="range" min="0" max="100" step="5" :value="o.pct" :disabled="o.disabled"
              @input="setOpenPct(o, +$event.target.value)" />
            <span class="dh-pct">{{ o.pct }}%</span>
          </div>
        </div>
        <div class="drawer-heights">
          <span class="dh-title">Altura de cada cajón (proporción, de arriba a abajo)</span>
          <div v-for="(w, i) in drawerHeights" :key="i" class="dh-row">
            <span>Cajón {{ i + 1 }}</span>
            <input type="number" min="0.2" max="10" step="0.1" :value="w"
              @change="setDrawerHeight(i, +$event.target.value)" />
            <span class="dh-pct">{{ Math.round(w / drawerHeightsSum * 100) }}%</span>
          </div>
          <button v-if="mod.structure.drawer_heights" type="button" class="dh-reset"
            @click="project.updateSelectedStructure({ drawer_heights: null })">Todos iguales</button>
        </div>
      </template>
      <label>
        Largo del cajón (mm)
        <select :value="mod.structure.drawer_depth || 0"
          @change="project.updateSelectedStructure({ drawer_depth: +$event.target.value || null })">
          <option :value="0">Automático</option>
          <option v-for="d in [250, 300, 350, 400, 450, 500]" :key="d" :value="d">{{ d }}</option>
        </select>
      </label>
      <label>
        Luz de la caja arriba y abajo
        <select :value="mod.structure.drawer_box_gap ?? 20"
          @change="project.updateSelectedStructure({ drawer_box_gap: +$event.target.value })">
          <option :value="15">15mm</option>
          <option :value="20">20mm (tradicional)</option>
          <option :value="25">25mm</option>
        </select>
      </label>
      <label>
        Tipo de guía
        <select :value="mod.structure.drawer_slide || 'side'" @change="project.updateSelectedStructure({ drawer_slide: $event.target.value })">
          <option value="side">Telescópica lateral (a bolillas)</option>
          <option value="under">Oculta bajo el cajón (tipo Blum / Hettich Quadro)</option>
        </select>
      </label>
      <label>
        Largo de la guía
        <select :value="mod.structure.drawer_slide_length || ''" @change="project.updateSelectedStructure({ drawer_slide_length: +$event.target.value || null })">
          <option value="">Automático ({{ slideInfo?.length || '—' }}mm, el mayor que entra)</option>
          <option v-for="l in SLIDE_LENGTHS" :key="l" :value="l">{{ l }}mm</option>
        </select>
      </label>
      <label v-if="mod.structure.drawer_slide === 'under'">
        Cierre
        <select :value="mod.structure.drawer_slide_close || 'soft'" @change="project.updateSelectedStructure({ drawer_slide_close: $event.target.value })">
          <option value="soft">Cierre suave (con freno)</option>
          <option value="push">Expulsor (push to open, sin tirador)</option>
        </select>
      </label>
      <p v-if="mod.structure.drawer_slide === 'under'" class="dh-note">La guía va debajo del cajón y no se ve: 5mm por lado entre la caja y el mueble, el fondo levantado 13mm y la caja del largo de la guía. Laterales del cajón de hasta 16mm.</p>
      <label v-if="mod.structure.drawer_slide !== 'under'">
        Holgura guía telescópica
        <select :value="mod.structure.slide_clearance ?? 13"
          @change="project.updateSelectedStructure({ slide_clearance: +$event.target.value })">
          <option :value="12">12mm por lado</option>
          <option :value="13">13mm por lado</option>
        </select>
      </label>
      <label v-if="mod.structure.drawer_slide !== 'under'" title="Además de la holgura de las guías: la caja sale esta medida más angosta en total (la mitad por lado) para que entre justa sin forzar.">
        Holgura de montaje de la caja (mm, total)
        <input type="number" min="0" max="10" step="0.5" :value="mod.structure.drawer_box_fit ?? 2"
          @change="project.updateSelectedStructure({ drawer_box_fit: clamp(+$event.target.value || 0, 0, 10) })" />
      </label>
      <label>
        Fondo del cajón
        <select :value="drawerBottomMode(mod.structure, drawerBottomPiece?.dimensions.height || 3)" :disabled="mod.structure.drawer_slide === 'under'"
          @change="project.updateSelectedStructure({ drawer_bottom: $event.target.value })">
          <option v-if="mod.structure.drawer_slide === 'under'" value="under">Por dentro, levantado 13mm (guía oculta)</option>
          <option value="grooved">Ranurado (embutido 10mm)</option>
          <option value="inside">Por dentro (medida interna)</option>
          <option value="outside">Por fuera (clavado)</option>
          <option value="outside_raised">Por fuera elevado (guías de rueditas)</option>
        </select>
      </label>
      <label v-if="mod.structure.drawer_bottom === 'outside_raised'" title="Distancia del borde de abajo del frente a la cara de abajo del fondo: el fondo y las guías quedan ocultos detrás del frente.">
        Elevación del fondo (mm)
        <input type="number" min="0" max="60" step="1" :value="mod.structure.drawer_bottom_raise ?? DRAWER_RAISE_DEFAULT"
          @change="project.updateSelectedStructure({ drawer_bottom_raise: clamp(Math.round(+$event.target.value), 0, 60) })" />
      </label>
      <div v-if="mod.structure.drawer_bottom === 'outside_raised'" class="gap-presets">
        <button v-for="g in [15, 18]" :key="g" type="button" :class="{ on: (mod.structure.drawer_bottom_raise ?? DRAWER_RAISE_DEFAULT) === g }"
          @click="project.updateSelectedStructure({ drawer_bottom_raise: g })">{{ g }} mm</button>
      </div>
      <label>
        Placa del fondo del cajón
        <select :value="mod.structure.drawer_bottom_material_id || ''" @change="setDrawerBottomBoard($event.target.value)">
          <option value="">Igual que el mueble ({{ moduleBoardName }})</option>
          <option v-for="m in bottomBoards" :key="m.code" :value="m.code">{{ m.name }}</option>
        </select>
      </label>
      <div class="gap-presets">
        <button type="button" :class="{ on: !mod.structure.drawer_bottom_material_id }" @click="setDrawerBottomBoard('')">Placa del mueble</button>
        <button type="button" :class="{ on: mod.structure.drawer_bottom_material_id === 'MDF-BLA-3' }" @click="setDrawerBottomBoard('MDF-BLA-3')">MDF 3 mm</button>
      </div>
      <p v-if="drawerBottomPiece" class="dh-note">
        Fondo de cada cajón: {{ drawerBottomPiece.dimensions.width }} × {{ drawerBottomPiece.dimensions.depth }} mm,
        espesor {{ drawerBottomPiece.dimensions.height }} mm (se recalcula solo).
      </p>
      <template v-if="mod.structure.pedestal">
      <label>
        Lado de la cajonera
        <select :value="mod.structure.pedestal.side" @change="setPedestal({ side: $event.target.value })">
          <option value="left">Izquierda</option>
          <option value="right">Derecha</option>
          <option value="both">Ambos lados</option>
        </select>
      </label>
      <label>
        Cajones de la cajonera
        <input type="number" min="1" max="5" step="1" :value="mod.structure.pedestal.drawers"
          @change="setPedestal({ drawers: clamp(+$event.target.value, 1, 5) })" />
      </label>
      <label>
        Ancho cajonera (mm)
        <input type="number" min="250" max="800" step="10" :value="mod.structure.pedestal.width"
          @change="setPedestal({ width: clamp(+$event.target.value, 250, 800) })" />
      </label>
      </template>
    </details>

    <details class="dd" v-if="mod.structure.table" open v-remember-open="'rp-legs'" v-show="layerOn('estructura')" :data-layer="'estructura'">
      <summary><i class="sdot" style="--dot: #a16207" aria-hidden="true"></i>Patas</summary>
      <label>
        Perfil
        <select :value="legsCfg.profile" @change="setLegs({ profile: $event.target.value })">
          <option value="wood">Madera (se corta de la placa)</option>
          <option value="square_tube">Caño cuadrado de hierro</option>
          <option value="round_tube">Caño redondo de hierro</option>
        </select>
      </label>
      <label>
        Medida (mm)
        <input type="number" min="15" max="120" step="5"
          :value="legsCfg.size"
          @change="setLegs({ size: clamp(+$event.target.value, 15, 120) })" />
      </label>
      <template v-if="legsCfg.profile !== 'wood'">
        <label>
          Modelo de base
          <select :value="legsCfg.style || 'straight'" @change="setLegs({ style: $event.target.value })">
            <option value="straight">4 patas rectas</option>
            <option value="frame">Marco rectangular (cerrado)</option>
            <option value="u">Marco en U invertida</option>
            <option value="trapezoid">Trapecio</option>
            <option value="x">En X</option>
          </select>
        </label>
        <template v-if="(legsCfg.style || 'straight') !== 'straight'">
          <label>
            Entrada del marco desde el borde (mm)
            <input type="number" min="0" max="400" step="5" :value="legsCfg.inset ?? 60"
              @change="setLegs({ inset: clamp(+$event.target.value, 0, 400) })" />
          </label>
          <label class="chk">
            <input type="checkbox" :checked="!!legsCfg.stretcher" @change="setLegs({ stretcher: $event.target.checked })" />
            Travesaño entre los marcos
          </label>
        </template>
      </template>
      <label class="chk">
        <input type="checkbox" :checked="!!mod.structure.apron"
          @change="project.updateSelectedStructure({ apron: $event.target.checked ? { height: 80 } : null })" />
        Bastidor bajo la tapa (fajas entre patas)
      </label>
      <label v-if="mod.structure.apron">
        Alto del bastidor (mm)
        <input type="number" min="40" max="250" step="5" :value="mod.structure.apron.height || 80"
          @change="project.updateSelectedStructure({ apron: { height: clamp(+$event.target.value, 40, 250) } })" />
      </label>
      <label class="chk">
        <input type="checkbox" :checked="!!mod.structure.lower_shelf"
          @change="project.updateSelectedStructure({ lower_shelf: $event.target.checked ? { height: 120 } : null })" />
        Estante inferior
      </label>
      <label v-if="mod.structure.lower_shelf">
        Altura del estante desde el piso (mm)
        <input type="number" min="60" max="1000" step="10" :value="mod.structure.lower_shelf.height || 120"
          @change="project.updateSelectedStructure({ lower_shelf: { height: clamp(+$event.target.value, 60, 1000) } })" />
      </label>
    </details>

    <details class="dd" v-if="!isSingle && (isCorner ? cornerCfg.doors !== 'none' : (compType !== 'open' || mod.structure.pedestal || hasSpaceDoors))" v-remember-open="'rp-handle'" v-show="layerOn('frentes')" :data-layer="'frentes'">
      <summary><i class="sdot" style="--dot: #ec4899" aria-hidden="true"></i>Tirador</summary>
      <label>
        Tipo
        <select :value="handleCfg.type" @change="onHandleType($event.target.value)">
          <option value="none">Sin tirador</option>
          <option value="boton">Botón</option>
          <option value="barra">Barra</option>
          <option value="perfil_placa">Perfil tirador p/ placa ({{ profileBoard }} mm)</option>
          <option value="perfil_versatile">Perfil tirador Versatile (anodizado)</option>
          <template v-if="!isCorner">
            <option value="gola">Gola</option>
            <option value="gola_vertical">Perfil U (gola vertical, puertas corredizas)</option>
          </template>
          <option value="unera">Uñera</option>
          <option v-if="!isCorner" value="calado">Calado (corte arriba en el frente del cajón)</option>
        </select>
      </label>
      <template v-if="handleCfg.type === 'calado'">
        <div class="field">
          <span class="dh-title">Estilo rápido</span>
          <div class="gap-presets">
            <button v-for="st in CALADO_STYLES" :key="st.key" type="button" :class="{ on: caladoStyleOn(st) }"
              @click="setHandle(st.values)">{{ st.label }}</button>
          </div>
        </div>
        <label>
          Lado del frente
          <select :value="caladoCfg.edge" @change="setHandle({ calado_edge: $event.target.value })">
            <option value="top">Arriba</option>
            <option value="bottom">Abajo</option>
            <option value="left">Izquierda</option>
            <option value="right">Derecha</option>
          </select>
        </label>
        <label>
          Posición
          <select :value="caladoCfg.align" @change="setHandle({ calado_align: $event.target.value })">
            <option value="center">Centrado</option>
            <option value="start">{{ caladoHorizontal ? 'Hasta el costado izquierdo' : 'Hasta arriba' }}</option>
            <option value="end">{{ caladoHorizontal ? 'Hasta el costado derecho' : 'Hasta abajo' }}</option>
          </select>
        </label>
        <div class="field">
          <label>
            Ancho del calado (mm)
            <input type="number" min="30" max="2000" step="5" :value="caladoCfg.width"
              @change="setHandle({ calado_width: clamp(Math.round(+$event.target.value), 30, 2000) })" />
          </label>
          <div class="gap-presets">
            <button v-for="w in [100, 150, 200, 300]" :key="w" type="button" :class="{ on: caladoCfg.width === w }"
              @click="setHandle({ calado_width: w })">{{ w }}</button>
          </div>
        </div>
        <div class="field">
          <label>
            Profundidad del calado (mm)
            <input type="number" min="5" max="200" step="1" :value="caladoCfg.height"
              @change="setHandle({ calado_height: clamp(Math.round(+$event.target.value), 5, 200) })" />
          </label>
          <div class="gap-presets">
            <button v-for="h in [20, 25, 30, 40]" :key="h" type="button" :class="{ on: caladoCfg.height === h }"
              @click="setHandle({ calado_height: h })">{{ h }}</button>
          </div>
        </div>
        <label class="range-row">
          <span>Inclinación de los lados <b>{{ caladoCfg.slant }}°</b></span>
          <input type="range" min="0" max="60" step="5" :value="caladoCfg.slant"
            @change="setHandle({ calado_slant: +$event.target.value })" />
        </label>
        <label class="range-row">
          <span>Curva de las esquinas <b>{{ caladoCfg.radius }} mm</b></span>
          <input type="range" min="0" max="60" step="1" :value="caladoCfg.radius"
            @change="setHandle({ calado_radius: +$event.target.value })" />
        </label>
        <p class="dh-note">Es el agarre del cajón: no lleva tirador. Si el frente es más chico, el corte se ajusta solo. En puertas no se aplica.</p>
      </template>
      <div v-if="handleCfg.type === 'none' && mod.structure.mount === 'wall' && !isCorner" class="field">
        <label>
          Base elevada para el dedo (mm)
          <input type="number" min="0" max="150" step="1" :value="baseRaise"
            @change="project.updateSelectedStructure({ base_raise: clamp(Math.round(+$event.target.value || 0), 0, 150) })" />
        </label>
        <div class="gap-presets">
          <button v-for="r in [0, 15, 18, 36]" :key="r" type="button" :class="{ on: baseRaise === r }"
            @click="project.updateSelectedStructure({ base_raise: r })">{{ r ? r : 'No' }}</button>
        </div>
        <p class="dh-note">La base sube y abajo queda una faja del ancho de la base retirada {{ FINGER_PULL.setback }} mm: se agarra la puerta desde abajo. La puerta no cambia de medida.</p>
      </div>
      <template v-if="handleCfg.type === 'perfil_placa' || handleCfg.type === 'perfil_versatile'">
        <label>
          Canto
          <select :value="['top', 'bottom'].includes(handleCfg.position) ? handleCfg.position : 'auto'" @change="setHandle({ position: $event.target.value })">
            <option value="auto">Automático (arriba; en alacenas, abajo)</option>
            <option value="top">Arriba</option>
            <option value="bottom">Abajo</option>
          </select>
        </label>
        <p v-if="handleCfg.type === 'perfil_placa'" class="dh-note">
          Perfil de aluminio a lo ancho de cada frente, calzado sobre el canto (placa de {{ profileBoard }} mm,
          {{ profileSpec.height }} × {{ profileSpec.depth }} mm). La placa del frente se corta
          {{ profileCut }} mm más corta y el frente completo mantiene su medida. Se suma en metros (barra de 5,90 m).
        </p>
        <p v-else class="dh-note">Perfil de aluminio anodizado a lo ancho de cada frente, sobre la cara junto al canto. Se suma en metros (barra de 3 m).</p>
      </template>
      <div class="front-all">
        <span class="front-all-title">Usar este tirador en todo el proyecto</span>
        <select v-model="handleAllScope" aria-label="En qué frentes">
          <option value="all">Puertas y cajones</option>
          <option value="doors">Solo puertas</option>
          <option value="drawers">Solo cajones</option>
        </select>
        <button type="button" class="add" @click="applyHandleAll">Aplicar a todos los muebles</button>
        <small class="hint-inline">{{ handleAllMsg || 'También lo usan los muebles que agregues después.' }}</small>
      </div>
      <label v-if="handleCfg.type === 'barra'">
        Largo de barra (mm)
        <select :value="handleCfg.size" @change="setHandle({ size: +$event.target.value })">
          <option v-for="s in [96, 128, 160, 192, 256, 320]" :key="s" :value="s">{{ s }}</option>
        </select>
      </label>
      <template v-if="['boton', 'barra', 'unera'].includes(handleCfg.type)">
        <label>
          Posición
          <select :value="handleCfg.position || 'auto'" @change="onHandlePosition($event.target.value)">
            <option value="auto">Automática</option>
            <optgroup label="Centrado">
              <option value="top-center">Arriba (centro)</option>
              <option value="center">Centro</option>
              <option value="bottom-center">Abajo (centro)</option>
            </optgroup>
            <optgroup label="Esquinas (horizontal)">
              <option value="top-left">Arriba a la izquierda</option>
              <option value="top-right">Arriba a la derecha</option>
              <option value="bottom-left">Abajo a la izquierda</option>
              <option value="bottom-right">Abajo a la derecha</option>
              <option value="top-open">Arriba, del lado que abre</option>
              <option value="bottom-open">Abajo, del lado que abre</option>
            </optgroup>
            <optgroup label="Lateral (vertical)">
              <option value="side">Lateral del lado que abre (centro)</option>
              <option value="side-upper">Lateral del lado que abre, arriba</option>
              <option value="side-lower">Lateral del lado que abre, abajo</option>
              <option value="side-left">Lateral izquierdo</option>
              <option value="side-right">Lateral derecho</option>
            </optgroup>
            <option value="manual">Manual (elegís dónde)…</option>
          </select>
        </label>
        <!-- Mini frente: muestra dónde queda el tirador; en Manual, un clic lo ubica. -->
        <div class="handle-pick">
          <svg :viewBox="`0 0 ${handlePreview.w} ${handlePreview.h}`" :width="handlePreview.w" :height="handlePreview.h" class="handle-pick-svg"
            :class="{ manual: handleCfg.position === 'manual' }" @click="onHandlePickClick"
            role="img" :aria-label="'Ubicación del tirador en ' + handlePreview.name">
            <rect x="0" y="0" :width="handlePreview.w" :height="handlePreview.h" rx="6" class="hpk-front" />
            <rect :x="handlePreview.hx - handlePreview.hw / 2" :y="handlePreview.hy - handlePreview.hh / 2"
              :width="handlePreview.hw" :height="handlePreview.hh" rx="4" class="hpk-handle" />
          </svg>
          <small class="hint-inline">
            {{ handleCfg.position === 'manual' ? 'Tocá el frente para ubicar el tirador.' : 'Vista de ' + handlePreview.name + '.' }}
            Medidas desde el canto izquierdo y el de arriba.
          </small>
        </div>
        <template v-if="handleCfg.position === 'manual'">
          <div class="handle-xy">
            <label>
              {{ handleRefMirrored ? 'Desde la derecha (mm)' : 'Desde la izquierda (mm)' }}
              <input type="number" min="0" step="1" :value="Math.round(handleManual.x)"
                @change="setHandle({ manual_x: Math.max(0, Math.round(+$event.target.value || 0)) })" />
            </label>
            <label>
              Desde arriba (mm)
              <input type="number" min="0" step="1" :value="Math.round(handleManual.y)"
                @change="setHandle({ manual_y: Math.max(0, Math.round(+$event.target.value || 0)) })" />
            </label>
          </div>
          <label class="chk">
            <input type="checkbox" :checked="handleCfg.manual_mirror !== false"
              @change="setHandle({ manual_mirror: $event.target.checked })" />
            Espejar en las puertas que abren al revés (par simétrico)
          </label>
          <label v-if="handleCfg.type !== 'boton'">
            Orientación
            <select :value="handleCfg.manual_vertical ? 'v' : 'h'" @change="setHandle({ manual_vertical: $event.target.value === 'v' })">
              <option value="h">Horizontal ↔</option>
              <option value="v">Vertical ↕</option>
            </select>
          </label>
          <p class="dh-note">Vale para todos los frentes de este mueble; si un frente es más chico, el tirador se corre para no salirse.</p>
        </template>
      </template>
    </details>

    <details class="dd" v-remember-open="'rp-look'" v-show="layerOn('acabado')" :data-layer="'acabado'">
      <summary><i class="sdot" style="--dot: #14b8a6" aria-hidden="true"></i>{{ mod.isWall ? 'Pared — apariencia' : 'Apariencia' }}</summary>
      <label>
        Material
        <select :value="mod.parameters.material_id" @change="onMaterial($event.target.value)">
          <option v-for="m in materials" :key="m.code" :value="m.code">{{ m.name }}</option>
        </select>
      </label>
      <label class="color-row">
        Color sólido
        <span class="color-inputs">
          <input type="color" :value="mod.parameters.custom_color || '#f5f5f0'"
            @input="project.updateSelectedParams({ custom_color: $event.target.value })" />
          <button v-if="mod.parameters.custom_color" class="clear-color"
            @click="project.updateSelectedParams({ custom_color: null })">Usar material</button>
        </span>
      </label>
      <div v-if="!mod.isWall" class="field">
        <span class="dh-note">Textura de la placa (vale para toda la cuenta)</span>
        <BoardTexture :code="mod.parameters.material_id" compact />
      </div>
      <label v-if="!mod.isWall">
        Sentido de la veta (para el corte)
        <select :value="mod.structure.grain || ''" @change="project.updateSelectedStructure({ grain: $event.target.value || undefined })">
          <option value="">Según el material</option>
          <option value="auto">Vertical en laterales/puertas, horizontal en tapas/estantes</option>
          <option value="vertical">Toda vertical ↕</option>
          <option value="horizontal">Toda horizontal ↔</option>
          <option value="none">Sin veta (se puede rotar al cortar)</option>
        </select>
      </label>
      <label v-if="!mod.isWall && compType !== 'open'">
        Veta de puertas y frentes de cajón
        <select :value="mod.structure.grain_fronts || ''" @change="project.updateSelectedStructure({ grain_fronts: $event.target.value || undefined })">
          <option value="">Igual que el mueble</option>
          <option value="vertical">Vertical ↕</option>
          <option value="horizontal">Horizontal ↔</option>
          <option value="none">Sin veta</option>
        </select>
      </label>
      <p v-if="!mod.isWall" class="dh-note">La veta elegida se ve en el 3D y en la foto, y el plano de corte la respeta: esas piezas no se giran en el tablero.</p>
      <label class="color-row">
        Textura (imagen ~500×500px)
        <span class="color-inputs">
          <input type="file" accept="image/*" class="file-input" @change="onTexture" />
          <button v-if="mod.parameters.custom_texture" class="clear-color"
            @click="project.updateSelectedParams({ custom_texture: null })">Quitar</button>
        </span>
      </label>
      <label v-if="mod.isWall">
        Transparencia (%)  <span class="hint-inline">0 = sólida · 100 = invisible</span>
        <input type="number" min="0" max="100" step="5"
          :value="100 - (mod.parameters.wall_opacity ?? 90)"
          @change="project.updateSelectedParams({ wall_opacity: 100 - clamp(+$event.target.value, 0, 100) })" />
      </label>
    </details>

    <details v-if="canClad" class="dd" v-remember-open="'rp-cladding'" v-show="layerOn('acabado')" :data-layer="'acabado'">
      <summary><i class="sdot" style="--dot: #a855f7" aria-hidden="true"></i>Recubrimiento externo</summary>
      <p class="dh-note">Placas por fuera del mueble (de otro color o material), como un encajonado. La medida del mueble es la total: el cuerpo se achica hacia adentro.</p>
      <div class="clad-sides">
        <label v-for="s in CLAD_SIDES" :key="s.key" class="chk">
          <input type="checkbox" :checked="!!cladCfg[s.key]" @change="setCladding({ [s.key]: $event.target.checked })" />
          {{ s.label }}
        </label>
      </div>
      <div class="gap-presets">
        <button type="button" @click="setCladding({ left: true, right: true, top: false, bottom: false })">Ambos lados</button>
        <button type="button" @click="setCladding({ left: true, right: true, top: true, bottom: false })">Encajonado</button>
        <button type="button" @click="setCladding({ left: false, right: false, top: false, bottom: false })">Sin recubrimiento</button>
      </div>
      <template v-if="cladOn">
        <label>
          Placa del recubrimiento
          <select :value="cladCfg.material_id || ''" @change="setCladBoard($event.target.value)">
            <option value="">Igual que el mueble</option>
            <option v-for="m in materials" :key="m.code" :value="m.code">{{ m.name }}</option>
          </select>
        </label>
        <label>
          De fondo llega
          <select :value="cladCfg.front || 'doors'" @change="setCladding({ front: $event.target.value })">
            <option value="doors">Al ras de las puertas/frentes</option>
            <option value="body">Al ras del cuerpo</option>
          </select>
        </label>
        <p class="dh-note">Se atornilla desde adentro del mueble (tornillos cortos marcados en el 3D y el CSV) o se pega. Las piezas salen en la lista de corte.</p>
      </template>
    </details>

    <details v-if="!mod.isWall && !isSingle" class="dd" v-remember-open="'rp-banding-all'" v-show="layerOn('acabado')" :data-layer="'acabado'">
      <summary><i class="sdot" style="--dot: #84cc16" aria-hidden="true"></i>Tapacantos del mueble</summary>
      <p class="tip">Aplicá el mismo tapacanto a todo de una vez. Para hacerlo pieza por pieza, seleccioná la pieza en el visor o en la lista de Piezas.</p>
      <label>
        Tapacanto
        <span class="canto-select">
          <span class="canto-swatch" :style="{ background: bulkCanto?.color || '#84cc16' }"></span>
          <select v-model="bulkCantoId">
            <option v-for="c in catalog.cantoChoices" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </span>
      </label>
      <div class="bulk-row">
        <button type="button" class="bulk-btn" @click="applyBandingAll" title="Puertas y frentes: 4 lados. Cuerpo: solo los cantos que se ven (no los atornillados, ni los de atrás con fondo clavado, ni los del piso/zócalo).">Todo el mueble (cantos a la vista)</button>
        <span v-if="mod.structure.banding_all" class="bulk-state">
          <span class="canto-swatch sm" :style="{ background: mod.structure.banding_all.color }"></span>{{ mod.structure.banding_all.name }}
          <button type="button" class="bulk-x" title="Quitar" @click="clearBandingRule('banding_all')">✕</button>
        </span>
      </div>
      <div v-if="hasDrawers" class="bulk-row">
        <button type="button" class="bulk-btn" @click="applyBandingDrawers">Cajones: solo canto de arriba</button>
        <span v-if="mod.structure.banding_drawers" class="bulk-state">
          <span class="canto-swatch sm" :style="{ background: mod.structure.banding_drawers.color }"></span>{{ mod.structure.banding_drawers.name }}
          <button type="button" class="bulk-x" title="Quitar" @click="clearBandingRule('banding_drawers')">✕</button>
        </span>
      </div>
      <div v-for="r in frontRules" :key="r.key" class="bulk-row">
        <span class="bulk-label">{{ r.label }}</span>
        <span class="bulk-state">
          <span class="canto-swatch sm" :style="{ background: r.rule.color }"></span>{{ r.rule.name }}
          <button type="button" class="bulk-x" title="Quitar" @click="clearBandingRule(r.key)">✕</button>
        </span>
      </div>
      <p class="tip">"Todo el mueble" va en laterales, base, tapa, estantes, divisores, puertas y frentes (no en las cajas de los cajones ni en los fondos).</p>
      <button v-if="hasAnyBanding" type="button" class="dh-reset" @click="clearAllBanding">Quitar todos los cantos</button>
    </details>

    <details v-if="project.selectedSpace && project.selectedSpace.moduleId === mod.id" class="dd" open v-remember-open="'rp-space'" v-show="layerOn('piezas')" :data-layer="'piezas'">
      <summary><i class="sdot" style="--dot: #6366f1" aria-hidden="true"></i>Espacio seleccionado</summary>
      <p class="tip">Elegí qué agregar en este espacio vacío — se ajusta solo al fondo y a la altura de esa zona.</p>
      <div class="sides">
        <button class="add" @click="project.splitSelectedSpace('h')">+ Estante horizontal</button>
        <button class="add" @click="project.splitSelectedSpace('v')">+ Divisor vertical</button>
      </div>
      <h4 class="sub">Puerta en este espacio</h4>
      <SpaceDoorEditor :module-id="mod.id" :path="project.selectedSpace.path" :comp-type="compType" />
    </details>

    <details v-if="selPiece?.space_door_key" class="dd" open v-remember-open="'rp-space-door'" v-show="layerOn('frentes')" :data-layer="'frentes'">
      <summary><i class="sdot" style="--dot: #eab308" aria-hidden="true"></i>Puerta — {{ selPiece.name }}</summary>
      <SpaceDoorEditor :module-id="mod.id" :path="selPiece.space_door_path" :comp-type="compType" />
    </details>

    <details v-if="selPiece?.space_path" class="dd" open v-remember-open="'rp-position'" v-show="layerOn('piezas')" :data-layer="'piezas'">
      <summary><i class="sdot" style="--dot: #06b6d4" aria-hidden="true"></i>Posición — {{ selPiece.name }}</summary>
      <label>
        {{ selPiece.type === 'shelf' ? 'Altura desde abajo (mm)' : 'Posición desde la izquierda (mm)' }}
        <input type="number" step="10"
          :min="selPiece.space_range.start + 50" :max="selPiece.space_range.start + selPiece.space_range.size - 50"
          :value="selPiece.type === 'shelf' ? selPiece.box.cy : selPiece.box.cx"
          @change="setSpacePosition($event.target.value)" />
      </label>
      <p class="cut-info">Tecla Supr para quitarlo y unir el espacio de nuevo en uno solo.</p>
    </details>

    <details v-if="!mod.isWall && ledTargets.length" class="dd" v-remember-open="'rp-led'" v-show="layerOn('acabado')" :data-layer="'acabado'">
      <summary><i class="sdot" style="--dot: #facc15" aria-hidden="true"></i>Luz LED</summary>
      <p class="tip">Ranura para perfil de aluminio con tira LED. Medí el perfil real antes de ranurar: ancho del cuerpo + 0,5 mm.</p>
      <div v-for="t in ledTargets" :key="t.id" class="led-target">
        <label class="chk">
          <input type="checkbox" :checked="!!t.cfg" @change="t.set($event.target.checked ? { ...LED_DEFAULTS, face: t.vertical ? 'inner' : 'below' } : null)" />
          {{ t.title }}
        </label>
        <p v-if="t.note" class="tip">{{ t.note }}</p>
        <template v-if="t.cfg">
          <label>
            Perfil
            <select :value="t.cfg.preset" @change="t.set({ ...t.cfg, preset: $event.target.value })">
              <option v-for="pr in LED_PRESETS" :key="pr.id" :value="pr.id">{{ pr.label }}</option>
            </select>
          </label>
          <template v-if="t.cfg.preset === 'custom'">
            <label>
              Ranura: ancho × profundidad (mm)
              <span class="dim-pair">
                <input type="number" min="5" max="60" step="0.5" :value="t.full.width" @change="t.set({ ...t.cfg, width: clamp(+$event.target.value, 5, 60) })" />
                <input type="number" min="3" max="40" step="0.5" :value="t.full.depth" @change="t.set({ ...t.cfg, depth: clamp(+$event.target.value, 3, 40) })" />
              </span>
            </label>
            <label>
              Tipo de perfil
              <select :value="t.full.profile" @change="t.set({ ...t.cfg, profile: $event.target.value })">
                <option value="flange">Con ala (tapa imperfecciones del corte)</option>
                <option value="flat">Sin ala (corte milimétrico, entra a presión)</option>
              </select>
            </label>
          </template>
          <label>
            Cara
            <select :value="t.full.face" @change="t.set({ ...t.cfg, face: $event.target.value })">
              <template v-if="t.vertical"><option value="inner">Interior</option><option value="outer">Exterior</option></template>
              <template v-else><option value="below">Abajo (ilumina hacia abajo)</option><option value="above">Arriba</option></template>
            </select>
          </label>
          <label>
            Posición
            <select :value="t.full.position" @change="t.set({ ...t.cfg, position: $event.target.value })">
              <option value="front">Cerca del frente</option>
              <option value="center">Centrada</option>
              <option value="back">Cerca de atrás</option>
            </select>
          </label>
          <label v-if="t.full.position !== 'center'">
            Distancia del borde a la ranura (mm)
            <input type="number" min="0" max="500" step="5" :value="t.full.offset" @change="t.set({ ...t.cfg, offset: clamp(+$event.target.value, 0, 500) })" />
          </label>
          <label>
            Margen a cada extremo (mm)
            <input type="number" min="0" max="300" step="5" :value="t.full.margin" @change="t.set({ ...t.cfg, margin: clamp(+$event.target.value, 0, 300) })" />
          </label>
          <label>
            Pasacable (mm, 0 = sin)
            <input type="number" min="0" max="20" step="1" :value="t.full.cable_hole" @change="t.set({ ...t.cfg, cable_hole: clamp(+$event.target.value, 0, 20) })" />
          </label>
          <label>
            Color de la luz
            <select :value="t.full.color" @change="t.set({ ...t.cfg, color: $event.target.value })">
              <option v-for="(c, k) in LED_COLORS" :key="k" :value="k">{{ c.label }}</option>
            </select>
          </label>
          <p v-if="t.info" class="dh-note">{{ t.info }}</p>
          <p v-if="t.warning" class="led-warn">⚠ {{ t.warning }}</p>
        </template>
      </div>
    </details>

    <!-- Pieza elegida: sus medidas propias (no cambia el resto del mueble) -->
    <details v-if="selPiece && !mod.isWall && selPiece.box && selPiece.type !== 'handle'" class="dd" open v-remember-open="'rp-piece-size'">
      <summary><i class="sdot" style="--dot: #0ea5e9" aria-hidden="true"></i>Medidas — {{ selPiece.name }}</summary>
      <div class="piece-size">
        <p class="ps-title">Medidas de esta pieza <span v-if="pieceSizeOv" class="ps-badge">propias</span></p>
        <div class="ps-grid">
          <div v-for="ax in PS_AXES" :key="ax.k" class="ps-field"><span>{{ ax.label }}</span>
            <input type="number" min="1" step="0.5" :aria-label="ax.label" :value="round1(selPiece.box[`s${ax.k}`])"
              @change="setPieceSize({ [`s${ax.k}`]: +$event.target.value > 0 ? +$event.target.value : null })" />
          </div>
        </div>
        <p class="ps-sub">Mover (mm)</p>
        <div class="ps-grid">
          <div v-for="ax in PS_AXES" :key="'d' + ax.k" class="ps-field"><span>{{ ax.move }}</span>
            <input type="number" step="1" :aria-label="`Mover ${ax.k.toUpperCase()}`" :value="pieceSizeOv?.[`d${ax.k}`] || 0"
              @change="setPieceSize({ [`d${ax.k}`]: +$event.target.value || null })" />
          </div>
        </div>
        <p class="ps-hint">Achica o agranda desde abajo a la izquierda (el frente queda en su lugar). Se mantiene aunque cambies la medida del mueble.</p>
        <button v-if="pieceSizeOv" type="button" class="ps-reset" @click="resetPieceSize">Volver a la medida automática</button>
      </div>
    </details>

    <details v-if="selPiece && !mod.isWall" class="dd" open v-remember-open="'rp-piece-banding'" v-show="layerOn('piezas')" :data-layer="'piezas'">
      <summary><i class="sdot" style="--dot: #22c55e" aria-hidden="true"></i>Cantos y veta — {{ selPiece.name }}</summary>
      <!-- Sentido de la veta: en placas maderadas define cómo se corta la pieza. -->
      <div class="grain-box" :class="{ wood: pieceHasGrain }">
        <span class="apply-label">Sentido de la veta{{ pieceHasGrain ? ' (placa maderada)' : '' }}</span>
        <label class="grain-row">
          <span class="sr-only">Veta de esta pieza</span>
          <select :value="mod.structure.grain_overrides?.[selPiece.name] || ''" @change="setPieceGrain($event.target.value)">
            <option value="">Igual que el mueble</option>
            <option value="vertical">Vertical ↕</option>
            <option value="horizontal">Horizontal ↔</option>
            <option value="none">Sin veta</option>
          </select>
        </label>
        <small class="hint-inline">{{ pieceHasGrain
          ? 'La placa tiene dibujo de madera: la veta va en la lista de corte y no se rota al optimizar.'
          : 'Esta placa es lisa: la veta solo cuenta si la fijás acá.' }}</small>
      </div>

      <span class="apply-label">Tapacantos de esta pieza</span>
      <p v-if="bandFromRule" class="tip">Viene del tapacanto del mueble. Si lo cambiás acá, queda a mano solo para esta pieza.</p>
      <div class="gap-presets band-presets">
        <button type="button" :class="{ on: bandMode === 'all' }" @click="setBandMode('all')" title="Los 4 cantos">4 lados</button>
        <button type="button" :class="{ on: bandMode === 'long' }" @click="setBandMode('long')" :title="`Los 2 cantos de ${bandLens.long} mm`">2 largos</button>
        <button type="button" :class="{ on: bandMode === 'short' }" @click="setBandMode('short')" :title="`Los 2 cantos de ${bandLens.short} mm`">2 cortos</button>
        <button type="button" :class="{ on: !bandShown.length }" @click="setBanding({ sides: [], sides_mode: 'custom' })">Ninguno</button>
      </div>
      <!-- Pintar lados: un toque en cada canto lo pone o lo saca. -->
      <div class="band-paint">
        <svg :viewBox="`-8 -8 ${bandSvg.w + 16} ${bandSvg.h + 16}`" :width="bandSvg.w + 16" :height="bandSvg.h + 16" role="group" aria-label="Pintar cantos">
          <rect x="0" y="0" :width="bandSvg.w" :height="bandSvg.h" class="bp-face" />
          <line v-for="e in bandSvg.edges" :key="e.k" :x1="e.x1" :y1="e.y1" :x2="e.x2" :y2="e.y2"
            class="bp-edge" :class="{ on: bandShown.includes(e.k) }"
            :style="bandShown.includes(e.k) ? { stroke: currentCanto?.color || '#84cc16' } : null"
            @click="toggleSide(e.k)">
            <title>{{ e.label }} ({{ e.len }} mm)</title>
          </line>
        </svg>
        <div class="sides">
          <label v-for="s in SIDES" :key="s.k" class="chk">
            <input type="checkbox" :checked="bandShown.includes(s.k)" @change="toggleSide(s.k)" />{{ s.label }}
          </label>
        </div>
      </div>
      <label>
        Tapacanto
        <span class="canto-select">
          <span class="canto-swatch" :style="{ background: workCanto?.color || '#84cc16' }"></span>
          <select :value="workCantoId || ''" @change="onWorkCanto($event.target.value)">
            <option v-for="c in catalog.cantoChoices" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </span>
      </label>
      <small v-if="bandShown.length && pieceCantoDiffers" class="hint-inline">
        Esta pieza tiene {{ currentCanto?.name || bandCfg.name }}.
        <button type="button" class="link-btn" @click="setBanding({})">Cambiar a {{ workCanto?.name }}</button>
      </small>
      <div class="apply-to">
        <span class="apply-label">Usar esta misma configuración en</span>
        <div class="band-scope">
          <button type="button" @click="applyBandingPiece">Solo esta pieza</button>
          <button type="button" @click="applyBandingScope('doors')">Todas las puertas</button>
          <button type="button" @click="applyBandingScope('drawers')">Todos los cajones (contrafrente)</button>
          <button type="button" @click="applyBandingScope('fronts')">Puertas y cajones</button>
          <button type="button" @click="applyBandingScope('module')">Todo el mueble</button>
        </div>
        <small class="hint-inline">{{ bandScopeMsg || 'Puertas y cajones: en todos los muebles del proyecto. «2 largos / 2 cortos» se adapta a la medida de cada frente. Después podés cambiar cualquier pieza sola.' }}</small>
      </div>
      <details v-if="!catalog.priceLock" class="new-canto" v-remember-open="'rp-new-canto'">
        <summary>+ Agregar mi tapacanto</summary>
        <input v-model="ncName" placeholder="Nombre (ej. PVC Wengue)" />
        <span class="nc-row">
          <select v-model.number="ncTh">
            <option :value="0.45">0.45mm</option>
            <option :value="1">1mm</option>
            <option :value="2">2mm</option>
          </select>
          <select v-model="ncProfile">
            <option value="flat">Recto</option>
            <option value="wavy">Rizado</option>
          </select>
          <input type="color" v-model="ncColor" />
          <button @click="createCanto">Crear</button>
        </span>
      </details>
      <p class="cut-info">Corte: {{ selPiece.dimensions.width }}×{{ selPiece.dimensions.height }}×{{ selPiece.dimensions.depth }}</p>
      <button v-if="selPiece.type === 'door' || selPiece.type === 'drawer_front'" class="open-btn"
        @click="project.toggleFront(mod.id, selPiece.name)">
        {{ (selPiece.type === 'door' ? !!project.openFronts[`${mod.id}|${selPiece.name}`] : openFraction(project.openFronts[`${mod.id}|${selPiece.name}`]) === 1) ? 'Cerrar' : 'Abrir' }}
        {{ selPiece.type === 'door' ? 'puerta' : 'cajón' }}
      </button>
      <button class="mini-delete" @click="project.removeSelectedPiece()">Eliminar esta pieza</button>
    </details>

    <details v-if="(selPiece || isMultiSelect) && !mod.isWall" class="dd" ref="formaSectionRef" v-remember-open="'rp-shape'" v-show="layerOn('piezas')" :data-layer="'piezas'">
      <summary><i class="sdot" style="--dot: #d946ef" aria-hidden="true"></i>Forma — {{ isMultiSelect ? `${project.multiSelectedPieceIds.length} piezas seleccionadas` : selPiece.name }}</summary>
      <div class="corner-grid">
        <label v-for="corner in CORNERS" :key="corner.key" class="corner-row">
          {{ corner.label }}
          <input type="range" min="0" max="100" step="1"
            :value="isMultiSelect ? 0 : (shapeCfg.corner_radii?.[corner.key] || 0)"
            @input="setCornerRadius(corner.key, +$event.target.value)" />
          <span class="corner-pct">{{ isMultiSelect ? 0 : (shapeCfg.corner_radii?.[corner.key] || 0) }}%</span>
        </label>
      </div>
    </details>

    <button v-if="mod.structure.removed?.length" class="restore"
      @click="project.updateSelectedStructure({ removed: [] })">
      Restaurar {{ mod.structure.removed.length }} pieza(s) eliminada(s)
    </button>

    <details class="dd" open v-remember-open="'rp-pieces'" v-show="layerOn('piezas')" :data-layer="'piezas'">
      <summary><i class="sdot" style="--dot: #64748b" aria-hidden="true"></i>Piezas ({{ mod.pieces.length }})</summary>
      <div class="pieces">
        <div
          v-for="p in mod.pieces" :key="p.id" class="piece-row"
          :class="{ selected: p.id === project.selectedPieceId }"
          @click="project.selectPiece(mod.id, p.id); project.clearMultiSelect()"
        >
          <span>{{ p.name }}<span v-if="p.banding_thickness" class="band-tag">C</span></span>
          <span class="piece-dims">{{ p.dimensions.width }}×{{ p.dimensions.height }}×{{ p.dimensions.depth }}</span>
          <button class="piece-lock" :class="{ on: project.isPieceLocked(mod, p.name) }"
            :title="project.isPieceLocked(mod, p.name) ? 'Pieza bloqueada (no se borra ni se separa): tocá para desbloquear' : 'Bloquear esta pieza'"
            @click.stop="project.togglePieceLock(mod.id, p.name)">{{ project.isPieceLocked(mod, p.name) ? '🔒' : '🔓' }}</button>
        </div>
      </div>
    </details>

    <button class="duplicate" @click="project.duplicateModule(mod.id)">⧉ Duplicar módulo</button>
    <button class="save-template" @click="saveAsTemplate">Guardar como módulo</button>
    <button class="delete" @click="project.removeSelected()">Eliminar módulo</button>
  </aside>
  <aside class="panel empty" :class="{ open: isOpen }" v-else>
    <p>Tocá un módulo de la biblioteca para agregarlo, o seleccioná uno en el visor.</p>
    <p class="tip">Con un módulo seleccionado: arrastralo o usá las flechas del gizmo. Tecla Supr elimina la selección.</p>
  </aside>
</template>

<script setup>
import BoardTexture from './BoardTexture.vue'
import { computed, ref, watch, nextTick } from 'vue'
import { useProjectStore } from '../../stores/project'
import { useCatalogStore } from '../../stores/catalog'
import { useSettingsStore } from '../../stores/settings'
import { paramLimits } from '../viewer/PushPullTool.js'
import { openFraction } from '../../engine/Fronts.js'
import { topRailsOf, fajaSetback, bandingRuleFor, ALL_SIDES, sidesForMode, bandFaceLengths, CALADO_DEFAULTS, islandConfig, cornerConfig, DRAWER_RAISE_DEFAULT, drawerBottomMode, SLIDE_LENGTHS, innerPlinth, INNER_PLINTH_DEFAULTS, FINGER_PULL, cornerTopRails, placaProfileFor, PROFILE_ENGAGE_MM } from '../../engine/ModuleTemplate.js'
import { LED_PRESETS, LED_COLORS, LED_DEFAULTS, ledConfig, ledGeometry, ledFor } from '../../engine/Led.js'
import SpaceDoorEditor from './SpaceDoorEditor.vue'
import { SLIDE_DEFAULTS } from '../../engine/SpaceDoors.js'
import { HINGE_TYPES, hingeConfig } from '../../engine/Hinges.js'

// Corredizas del placard: luces del riel (ver slidingLayout en ModuleTemplate.js).
const SLIDE_FIELDS = [
  { key: 'slide_gap', label: 'Luz entre hojas (mm)', def: SLIDE_DEFAULTS.gap, min: 1, max: 20, hint: 'Separación entre las vías del riel: cada hoja corre en la suya (espesor de la placa + esta luz).' },
  { key: 'slide_overlap', label: 'Solape entre hojas (mm)', def: SLIDE_DEFAULTS.overlap, min: 0, max: 100, hint: 'Cuánto tapa cada hoja a la vecina cerrada.' },
  { key: 'slide_bottom_gap', label: 'Luz abajo, sobre la base (mm)', def: SLIDE_DEFAULTS.bottom, min: 0, max: 60, hint: 'Lo que levantan las ruedas sobre el riel inferior.' },
  { key: 'slide_top_gap', label: 'Luz arriba, hasta la tapa (mm)', def: SLIDE_DEFAULTS.top, min: 5, max: 80, hint: 'Lugar para levantar la hoja y sacarla del riel.' }
]

const project = useProjectStore()
const catalog = useCatalogStore()

const ncName = ref('')
const ncTh = ref(0.45)
const ncColor = ref('#84cc16')
const ncProfile = ref('flat')

// En pantallas chicas el panel es un cajón superpuesto (ver @media en <style>);
// se abre solo al seleccionar algo para no exigir un toque extra en el flujo normal.
const isOpen = ref(false)
watch(() => project.selectedModuleId, (id) => { if (id) isOpen.value = true })


const mod = computed(() => project.selectedModule)
const isSingle = computed(() => !!mod.value?.structure.single)
const isCorner = computed(() => !!mod.value?.structure.corner)
// Perfil tirador p/ placa: el de 15 o el de 18 mm según el espesor del mueble.
const profileSpec = computed(() => placaProfileFor(+mod.value?.parameters.thickness || 18))
const profileBoard = computed(() => profileSpec.value.board)
const profileCut = computed(() => Math.round((profileSpec.value.height - PROFILE_ENGAGE_MM) * 10) / 10)
const hasTopRails = computed(() => isCorner.value ? !!cornerTopRails(mod.value.structure, mod.value.parameters?.height ?? 700) : mod.value?.structure.top === 'rails')
const cornerCfg = computed(() => (mod.value?.structure.corner ? cornerConfig(mod.value.structure) : {}))
// Puertas del esquinero: también mantiene el tipo de compartimento (cuenta bisagras en el despiece).
function setCornerDoors(doors) {
  project.updateSelectedStructure({
    corner: { ...mod.value.structure.corner, doors },
    compartment: { type: doors === 'none' ? 'open' : 'doors', count: doors === 'none' ? 0 : 2 }
  })
}
const isDesk = computed(() => !!mod.value?.structure.desk)
const fajaSetbackMm = computed(() => fajaSetback(mod.value.structure, mod.value.parameters.thickness, mod.value.parameters.depth))
// Isla sin mueble (hierro o cascada): como una mesa, no lleva Estructura/Fondo/Cajones.
const isIsland = computed(() => !!mod.value?.structure.island)
const islandCfg = computed(() => islandConfig(mod.value?.structure))
const isPlinth = computed(() => !!mod.value?.structure.plinth_frame)
const isTable = computed(() => !!mod.value?.structure.table || isPlinth.value || !!mod.value?.structure.countertop || (isIsland.value && islandCfg.value.base !== 'cabinet'))
const legsCfg = computed(() => ({ profile: 'wood', size: 60, style: 'straight', ...(mod.value?.structure.legs || {}) }))
const compType = computed(() => mod.value?.structure.compartment?.type || 'open')
// Proporciones de alto de los cajones (arriba -> abajo); todos iguales si no hay dato válido.
const drawerHeights = computed(() => {
  const n = mod.value?.structure.compartment?.count || 0
  const h = mod.value?.structure.drawer_heights
  return Array.isArray(h) && h.length === n && h.every((w) => Number.isFinite(w) && w > 0) ? h : Array(n).fill(1)
})
const drawerHeightsSum = computed(() => drawerHeights.value.reduce((t, w) => t + w, 0) || 1)
// Sliders de apertura: cada cajón (de arriba a abajo) y, si hay, el cubertero del de arriba.
// El cubertero solo se habilita con su cajón abierto y se cierra junto con él.
const drawerOpenList = computed(() => {
  const m = mod.value
  const n = m?.structure.compartment?.count || 0
  if (!m || compType.value !== 'drawers' || !n) return []
  const pct = (name) => Math.round(openFraction(project.openFronts[`${m.id}|${name}`]) * 100)
  const out = []
  for (let i = 0; i < n; i++) {
    const idx = n - i // el de arriba es el último del motor
    const name = `Frente cajón ${idx}`
    out.push({ key: name, name, label: `Cajón ${i + 1}`, pct: pct(name), disabled: false, tray: false })
    if (i === 0 && m.structure.drawer_cutlery) {
      const tname = `Cubertero cajón ${idx}`
      out.push({ key: tname, name: tname, label: '↳ Cubertero', pct: pct(tname), disabled: pct(name) === 0, tray: true, parent: name })
    }
  }
  return out
})
function setOpenPct(o, v) {
  const id = mod.value.id
  project.setFrontOpen(id, o.name, v / 100)
  // Al cerrar el cajón, su cubertero se cierra con él.
  const tray = drawerOpenList.value.find((x) => x.parent === o.name)
  if (tray && v === 0) project.setFrontOpen(id, tray.name, 0)
}
function setDrawerHeight(i, v) {
  const next = [...drawerHeights.value]
  next[i] = Number.isFinite(v) && v > 0 ? Math.min(10, Math.max(0.2, v)) : 1
  project.updateSelectedStructure({ drawer_heights: next })
}
const hasDrawers = computed(() => compType.value === 'drawers' || !!mod.value?.structure.pedestal)
const hasBackMode = computed(() => ['grooved', 'inside', 'outside'].includes(mod.value?.structure.back))
const frontCfg = computed(() => ({ mount: 'outside', overlay: 'half', gap: null, ...(mod.value?.structure.front || {}) }))
const selPiece = computed(() => mod.value?.pieces.find((p) => p.id === project.selectedPieceId))
// Medidas propias de la pieza elegida (structure.size_overrides, ver applySizeOverrides).
const PS_AXES = [{ k: 'x', label: 'Ancho (X)', move: '→ X' }, { k: 'y', label: 'Alto (Y)', move: '↑ Y' }, { k: 'z', label: 'Prof. (Z)', move: '↗ Z' }]
const round1 = (v) => Math.round(v * 10) / 10
const pieceSizeOv = computed(() => mod.value?.structure.size_overrides?.[selPiece.value?.name] || null)
function setPieceSize(patch) {
  const name = selPiece.value?.name
  if (!name) return
  const all = { ...(mod.value.structure.size_overrides || {}) }
  const cur = { ...(all[name] || {}), ...patch }
  for (const k of Object.keys(cur)) if (cur[k] == null || cur[k] === 0 || Number.isNaN(cur[k])) delete cur[k]
  if (Object.keys(cur).length) all[name] = cur
  else delete all[name]
  project.updateSelectedStructure({ size_overrides: all })
  project.snapshot?.()
}
function resetPieceSize() {
  const all = { ...(mod.value.structure.size_overrides || {}) }
  delete all[selPiece.value.name]
  project.updateSelectedStructure({ size_overrides: all })
  project.snapshot?.()
}
// Puertas por espacio (torres, módulos con puertas abajo…): su tirador 'auto'
// usa la configuración de Tirador del mueble, así que la sección se muestra.
const hasSpaceDoors = computed(() => Object.values(mod.value?.structure.space_doors || {}).some((d) => d && d.kind !== 'none'))

// Luz LED: reglas del mueble (estantes / base) y ajuste de la pieza seleccionada.
const LED_BOARD_TYPES = ['panel', 'shelf', 'door', 'drawer_front']
function setLedRule(key, cfg) {
  project.updateSelectedStructure({ led_rules: { ...(mod.value.structure.led_rules || {}), [key]: cfg } })
}
function setPieceLed(name, cfg) {
  const ov = { ...(mod.value.structure.led_overrides || {}) }
  if (cfg === null) delete ov[name]
  else ov[name] = cfg
  project.updateSelectedStructure({ led_overrides: ov })
}
const ledInfo = (piece, cfg) => {
  if (!piece || !cfg) return {}
  const g = ledGeometry(piece.box, cfg)
  return { info: `Tira de ${Math.round(g.length)} mm · ranura ${g.width}×${g.depth} mm`, warning: g.warning }
}
const ledTargets = computed(() => {
  const m = mod.value
  if (!m || m.isWall) return []
  const rules = m.structure.led_rules || {}
  const out = []
  const shelf = m.pieces.find((p) => p.type === 'shelf')
  if (shelf || rules.shelves) {
    out.push({ id: 'shelves', title: 'LED en todos los estantes', cfg: rules.shelves || null, full: ledConfig(rules.shelves),
      vertical: false, set: (c) => setLedRule('shelves', c), ...ledInfo(shelf, rules.shelves) })
  }
  const base = m.pieces.find((p) => p.name === 'Base')
  if (base || rules.base) {
    out.push({ id: 'base', title: 'LED en la base (luz bajo alacena)', cfg: rules.base || null, full: ledConfig(rules.base),
      vertical: false, set: (c) => setLedRule('base', c), ...ledInfo(base, rules.base) })
  }
  const p = selPiece.value
  if (p && LED_BOARD_TYPES.includes(p.type) && !p.glass) {
    const own = m.structure.led_overrides?.[p.name]
    // ¿La regla del mueble (estantes/base) le pone LED a esta pieza?
    const byRule = ledFor(p, { ...m.structure, led_overrides: {} })
    const cfg = own ? (own.enabled === false ? null : own) : byRule
    const vertical = Math.min(p.box.sx, p.box.sy, p.box.sz) !== p.box.sy
    out.push({
      id: 'piece', title: `LED en esta pieza (${p.name})`, cfg, full: ledConfig(cfg), vertical,
      note: !own && byRule ? 'Tiene LED por la regla del mueble. Si cambiás algo, vale solo para esta pieza.'
        : own?.enabled === false ? 'Sin LED en esta pieza aunque la regla del mueble lo ponga.' : '',
      // Apagar: si la regla la ilumina, queda marcada "sin LED"; si no, se borra el ajuste.
      set: (c) => setPieceLed(p.name, c === null ? (byRule ? { enabled: false } : null) : c),
      ...ledInfo(p, cfg)
    })
  }
  return out
})
const isMultiSelect = computed(() => project.multiSelectedPieceIds.length >= 2)

const SIDES = [
  { k: 'top', label: 'Arriba' }, { k: 'bottom', label: 'Abajo' },
  { k: 'left', label: 'Izq.' }, { k: 'right', label: 'Der.' }
]

const CORNERS = [
  { key: 'uv00', label: 'Esquina A' },
  { key: 'uv10', label: 'Esquina B' },
  { key: 'uv01', label: 'Esquina C' },
  { key: 'uv11', label: 'Esquina D' }
]
const formaSectionRef = ref(null)

// Canto efectivo de la pieza: el puesto a mano, o el de la regla del mueble
// (Tapacantos del mueble), o ninguno.
const bandOverride = computed(() => mod.value?.structure.banding_overrides?.[selPiece.value?.name])
const bandFromRule = computed(() => !bandOverride.value && selPiece.value ? bandingRuleFor(selPiece.value, mod.value.structure) : null)
const bandCfg = computed(() => bandOverride.value || bandFromRule.value || { sides: [], canto_id: catalog.cantoChoices[0]?.id })
// Lados que se ven pintados en esta pieza (con 'largos/cortos' resueltos a su medida).
const bandShown = computed(() => {
  const c = bandCfg.value
  return c.sides_mode && c.sides_mode !== 'custom' ? sidesForMode(c.sides_mode, selPiece.value?.box) : (c.sides || [])
})
const bandLens = computed(() => {
  const L = bandFaceLengths(selPiece.value?.box) || { tb: 0, lr: 0 }
  return { tb: Math.round(L.tb), lr: Math.round(L.lr), long: Math.round(Math.max(L.tb, L.lr)), short: Math.round(Math.min(L.tb, L.lr)) }
})
const bandMode = computed(() => {
  const c = bandCfg.value
  if (c.sides_mode && c.sides_mode !== 'custom') return c.sides_mode
  const sh = bandShown.value
  if (sh.length === 4) return 'all'
  const same = (a) => sh.length === 2 && a.every((x) => sh.includes(x))
  if (same(sidesForMode('long', selPiece.value?.box))) return 'long'
  if (same(sidesForMode('short', selPiece.value?.box))) return 'short'
  return 'custom'
})
// Mini pieza para pintar cantos (proporcional; máx. 180 × 110 px).
const bandSvg = computed(() => {
  const { tb, lr } = bandLens.value
  const k = Math.min(180 / Math.max(tb, 1), 110 / Math.max(lr, 1))
  const w = Math.max(30, tb * k), h = Math.max(24, lr * k)
  return {
    w, h,
    edges: [
      { k: 'top', label: 'Arriba', len: tb, x1: 0, y1: 0, x2: w, y2: 0 },
      { k: 'bottom', label: 'Abajo', len: tb, x1: 0, y1: h, x2: w, y2: h },
      { k: 'left', label: 'Izquierda', len: lr, x1: 0, y1: 0, x2: 0, y2: h },
      { k: 'right', label: 'Derecha', len: lr, x1: w, y1: 0, x2: w, y2: h }
    ]
  }
})
const pieceHasGrain = computed(() => {
  const code = selPiece.value?.material_id || mod.value?.parameters.material_id
  return !!catalog.materials?.find?.((m) => m.code === code)?.has_grain
})
const bandScopeMsg = ref('')
const pieceCantoDiffers = computed(() => !!bandCfg.value.canto_id && bandCfg.value.canto_id !== workCantoId.value)
// Elegir tapacanto: pasa a ser el de trabajo y, si la pieza ya tiene cantos, se los cambia.
function onWorkCanto(id) {
  workCantoId.value = id
  if (bandShown.value.length) setBanding({ canto_id: id })
}
function setBandMode(mode) {
  setBanding({ sides: sidesForMode(mode, selPiece.value?.box), sides_mode: mode })
}
// "Solo esta pieza": deja el canto puesto a mano en esta pieza (aunque venga de una regla).
function applyBandingPiece() {
  setBanding({})
  bandScopeMsg.value = 'Listo: queda solo en esta pieza.'
}

// Tapacanto "de trabajo": el último que elegiste. No cambia al tocar otra pieza
// u otro mueble (es el del catálogo que estás usando) y se recuerda al recargar.
const WORK_CANTO_KEY = 'kubapp_work_canto'
let savedWorkCanto = null
try { savedWorkCanto = localStorage.getItem(WORK_CANTO_KEY) } catch { /* sin storage */ }
const workCantoPick = ref(savedWorkCanto)
const workCantoId = computed({
  get: () => (catalog.cantoChoices.some((c) => c.id === workCantoPick.value) ? workCantoPick.value : catalog.cantoChoices[0]?.id || null),
  set: (id) => {
    workCantoPick.value = id
    try { localStorage.setItem(WORK_CANTO_KEY, id) } catch { /* sin storage */ }
  }
})
const workCanto = computed(() => catalog.cantos.find((c) => c.id === workCantoId.value))
// Tapacantos del mueble (de una vez): usa el mismo tapacanto de trabajo.
const bulkCantoId = workCantoId
const bulkCanto = workCanto
const hasAnyBanding = computed(() => {
  const st = mod.value?.structure
  return !!(st && (st.banding_all || st.banding_drawers || st.banding_doors || st.banding_drawer_fronts || Object.keys(st.banding_overrides || {}).length))
})
const frontRules = computed(() => {
  const st = mod.value?.structure || {}
  return [['banding_doors', 'Puertas'], ['banding_drawer_fronts', 'Frentes de cajón']]
    .filter(([k]) => st[k]).map(([key, label]) => ({ key, label, rule: st[key] }))
})
// "Aplicar este canto a…" (panel de la pieza): el canto y los lados de esta pieza.
function applyBandingScope(scope) {
  bandScopeMsg.value = { doors: 'Aplicado a todas las puertas del proyecto.', drawers: 'Aplicado a todos los frentes de cajón del proyecto.', fronts: 'Aplicado a puertas y cajones del proyecto.', module: 'Aplicado a todo el mueble.' }[scope] || ''
  const cfg = { ...bandCfg.value }
  const canto = workCanto.value || catalog.cantos.find((c) => c.id === cfg.canto_id)
  if (canto) Object.assign(cfg, cantoData(canto))
  project.applyBandingScope(scope, cfg)
}
function cantoData(c) {
  return { canto_id: c.id, thickness: c.thickness, color: c.color, name: c.name, profile: c.profile || 'flat' }
}
// Aplicar la regla borra los cantos puestos a mano en las piezas que cubre, así
// queda de verdad "todo igual"; después se puede volver a ajustar pieza por pieza.
function applyBandingRule(key, coversPiece) {
  if (!bulkCanto.value) return
  const st = mod.value.structure
  const overrides = { ...(st.banding_overrides || {}) }
  for (const p of mod.value.pieces) if (coversPiece(p)) delete overrides[p.name]
  project.updateSelectedStructure({ [key]: cantoData(bulkCanto.value), banding_overrides: overrides })
}
function applyBandingAll() {
  applyBandingRule('banding_all', (p) => bandingRuleFor(p, { banding_all: {} }))
  project.updateSelectedStructure({ banding_doors: null, banding_drawer_fronts: null })
}
function applyBandingDrawers() {
  applyBandingRule('banding_drawers', (p) => bandingRuleFor(p, { banding_drawers: {} }))
}
function clearBandingRule(key) {
  project.updateSelectedStructure({ [key]: null })
}
function clearAllBanding() {
  if (!confirm('¿Quitar todos los tapacantos de este mueble (también los puestos pieza por pieza)?')) return
  project.updateSelectedStructure({ banding_all: null, banding_drawers: null, banding_doors: null, banding_drawer_fronts: null, banding_overrides: {} })
}

// Placa del fondo del cajón: cualquier placa del catálogo; el espesor sale de la placa.
// Fondos: placas de MAVEQ y las propias (más la que ya tenga, si es vieja).
const bottomBoards = computed(() =>
  catalog.materials
    .filter((m) => !['vidrio', 'espejo'].includes(m.type))
    .filter((m) => String(m.code).startsWith('MV-') || m.custom ||
      m.code === mod.value?.structure.back_material_id || m.code === mod.value?.structure.drawer_bottom_material_id)
    .slice()
    .sort((a, b) => (a.thickness_mm || 0) - (b.thickness_mm || 0))
)
const moduleBoardName = computed(() => {
  const code = mod.value?.parameters.material_id
  return catalog.materials.find((x) => x.code === code)?.name || code || 'placa del mueble'
})
const slideInfo = computed(() => { const p = mod.value?.pieces.find((x) => x.type === 'drawer_slide'); return p ? { length: p.slide_length, kind: p.slide_kind } : null })
const drawerBottomPiece = computed(() => mod.value?.pieces.find((p) => /^Fondo cajón/.test(p.name)))
const backPiece = computed(() => mod.value?.pieces.find((p) => p.type === 'back'))
// Placa del fondo del mueble: el espesor sale de la placa (por defecto MDF 3mm).
function setBackBoard(code) {
  const m = catalog.materials.find((x) => x.code === code)
  project.updateSelectedStructure({
    back_material_id: m ? m.code : null,
    back_thickness: m ? +(m.thickness_mm || 3) : null
  })
}
function setDrawerBottomBoard(code) {
  const m = catalog.materials.find((x) => x.code === code)
  project.updateSelectedStructure({
    drawer_bottom_material_id: m ? m.code : null,
    drawer_bottom_thickness: m ? +(m.thickness_mm || 3) : null
  })
}
const currentCanto = computed(() => catalog.cantos.find((c) => c.id === bandCfg.value.canto_id))
const shapeCfg = computed(() =>
  mod.value?.structure.shape_overrides?.[selPiece.value?.name] || { corner_radii: {} }
)
const baseRaise = computed(() => mod.value?.structure.base_raise ?? FINGER_PULL.raise)
const handleCfg = computed(() => ({ type: 'barra', size: 128, position: 'auto', ...(frontCfg.value.handle || {}) }))

// Solo placas de MAVEQ (y las propias de la cuenta). Si el mueble tiene una
// placa genérica vieja, sigue apareciendo (marcada) para que el control la muestre.
const materials = computed(() => {
  const list = catalog.boardChoices
  if (!list.length) return [{ code: 'MV-1002', name: 'MDP Blanco Tx 18mm · MAVEQ 1002' }]
  const cur = mod.value?.parameters.material_id
  if (cur && !list.some((m) => m.code === cur)) {
    const old = catalog.materials.find((m) => m.code === cur)
    return [{ code: cur, name: `${old?.name || cur} (actual, no es de MAVEQ)` }, ...list]
  }
  return list
})

// Pared: 'width' es su largo real — tiene que poder llegar al tamaño del
// ambiente (metros), no el ~4m de un mueble — y 'depth' es su grosor, angosto.
// Mismos límites que usa el drag del push/pull (paramLimits), para que el
// campo numérico y el arrastre en 3D nunca se contradigan entre sí.
const paramFields = computed(() => {
  if (mod.value?.isWall) {
    return [
      { key: 'width', label: 'Ancho (mm)', min: paramLimits(true, 'width')[0], max: paramLimits(true, 'width')[1] },
      { key: 'height', label: 'Alto (mm)', min: paramLimits(true, 'height')[0], max: paramLimits(true, 'height')[1] },
      { key: 'depth', label: 'Espesor (mm)', min: paramLimits(true, 'depth')[0], max: paramLimits(true, 'depth')[1] }
    ]
  }
  return isSingle.value
    ? [
        { key: 'width', label: 'Ancho (mm)', min: 20, max: 4000 },
        { key: 'height', label: 'Alto (mm)', min: 20, max: 2800 },
        { key: 'depth', label: 'Espesor (mm)', min: 3, max: 50 }
      ]
    : [
        { key: 'width', label: 'Ancho (mm)', min: 200, max: 4000 },
        // Zócalos y mesadas son bajos (10 cm / 3 cm); el resto de los muebles desde 20 cm.
        { key: 'height', label: 'Alto (mm)', min: mod.value?.structure.plinth_frame ? 40 : mod.value?.structure.countertop ? 10 : 200, max: 2800 },
        { key: 'depth', label: 'Profundidad (mm)', min: 150, max: 1200 },
        { key: 'thickness', label: 'Espesor de placa — todo el mueble (mm)', min: 3, max: 36 }
      ]
})

// Pared del ambiente (borde rectangular o dibujado en el 2D): se edita el largo de adentro.
const roomWall = computed(() => !!mod.value?.isWall && (['back', 'left', 'right'].includes(mod.value.boundaryWall) ||
  (!!project.current.environments?.[0]?.room_drawn && /^poly:\d+$/.test(mod.value.boundaryWall || ''))))
const clamp = (v, min, max) => Math.min(Math.max(Number.isFinite(v) ? v : min, min), max)

function onParam(field, event) {
  const v = clamp(+event.target.value, field.min, field.max)
  if (field.key === 'thickness' && !mod.value?.isWall && !isSingle.value) { setModuleThickness(v); return }
  project.updateSelectedParams({ [field.key]: v })
}

// Espesor de placa del mueble: cambia TODAS sus placas (laterales, tapa, base,
// estantes, puertas y frentes) y, si el catálogo tiene la misma placa en ese
// espesor (ej. MDP Blanco Tx 18 → 15 mm), también el material — si no, la
// lista de corte pedía una placa de 18 mm cortada como si fuera de 15.
const thicknessMsg = ref('')
const boardFamily = (name) => String(name || '').split(' · ')[0].replace(/\b\d+([.,]\d+)?\s*mm\b/i, '').replace(/\s+/g, ' ').trim().toLowerCase()
function equivalentBoard(code, thickness) {
  const cur = catalog.materials.find((m) => m.code === code)
  if (!cur) return null
  if (Math.abs(+cur.thickness_mm - thickness) < 0.01) return cur
  const fam = boardFamily(cur.name)
  return catalog.boardChoices.find((m) => m.code !== cur.code && Math.abs(+m.thickness_mm - thickness) < 0.01 &&
    (m.type || '') === (cur.type || '') && boardFamily(m.name) === fam) || null
}
function setModuleThickness(v) {
  const code = mod.value.parameters.material_id
  const cur = catalog.materials.find((m) => m.code === code)
  const eq = equivalentBoard(code, v)
  if (eq && eq.code !== code) {
    project.updateSelectedParams({ thickness: v, material_id: eq.code })
    thicknessMsg.value = `Placa cambiada a ${eq.name.split(' · ')[0]} en todo el mueble.`
  } else {
    project.updateSelectedParams({ thickness: v })
    thicknessMsg.value = cur && +cur.thickness_mm && Math.abs(+cur.thickness_mm - v) > 0.01
      ? `Ojo: la placa elegida (${cur.name.split(' · ')[0]}) es de ${+cur.thickness_mm} mm y no hay la misma de ${v} mm en el catálogo. Elegí otra en Apariencia → Material.`
      : `Todas las placas del mueble quedan de ${v} mm.`
  }
}
// Elegir una placa de otro espesor: el mueble pasa a ese espesor.
function onMaterial(code) {
  const m = catalog.materials.find((x) => x.code === code)
  const t = +m?.thickness_mm
  const partial = { material_id: code }
  if (t >= 3 && t <= 36 && !mod.value.isWall && !isSingle.value && Math.abs(t - (mod.value.parameters.thickness || 0)) > 0.01) {
    partial.thickness = t
    thicknessMsg.value = `Espesor de placa: ${t} mm en todo el mueble (por la placa elegida).`
  }
  project.updateSelectedParams(partial)
}
watch(() => mod.value?.id, () => { thicknessMsg.value = '' })

const settings = useSettingsStore()
// Capas del panel: Todo / Medidas / Estructura / Frentes / Acabado / Piezas (se recuerda en la sesión).
const LAYERS = [
  { id: 'all', label: 'Todo' }, { id: 'medidas', label: 'Medidas' }, { id: 'estructura', label: 'Estructura' },
  { id: 'frentes', label: 'Frentes' }, { id: 'acabado', label: 'Acabado' }, { id: 'piezas', label: 'Piezas' }
]
const layer = ref((() => { try { return sessionStorage.getItem('kubiox-rp-layer') || 'all' } catch { return 'all' } })())
function setLayer(id) {
  layer.value = id
  try { sessionStorage.setItem('kubiox-rp-layer', id) } catch { /* sin storage */ }
}
const layerOn = (id) => layer.value === 'all' || layer.value === id
// Interfaz Pro: el panel toma el estilo del navegador (filas compactas, etiqueta y valor en la misma línea).
const isPro = computed(() => settings.uiMode === 'pro')
// Zócalo interno (placares): structure.inner_plinth, ver engine/ModuleTemplate.js.
const plinthCfg = computed(() => innerPlinth(mod.value?.structure))
const autoSlats = computed(() => mod.value ? mod.value.pieces.filter((p) => /^Travesaño zócalo/.test(p.name)).length : 0)
function setPlinth(partial) {
  const cur = mod.value.structure.inner_plinth || { ...INNER_PLINTH_DEFAULTS, enabled: false }
  project.updateSelectedStructure({ inner_plinth: { ...INNER_PLINTH_DEFAULTS, ...cur, ...partial } })
}
// Bisagras de cazoleta (structure.hinge, ver engine/Hinges.js).
const hingedDoor = computed(() => mod.value?.pieces.find((p) => p.type === 'door' && p.hinges) || null)
const hingeCfg = computed(() => hingeConfig(mod.value?.structure.hinge))
function setHinge(partial) {
  // Cambiar cantidad o distancia a la punta vuelve a repartirlas solas.
  const reset = 'count' in partial || 'offset' in partial ? { positions: null } : {}
  project.updateSelectedStructure({ hinge: { ...hingeCfg.value, ...reset, ...partial } })
}
// Subir/bajar bisagras a mano: se guardan las posiciones de todas (mm desde abajo).
const hingePositions = () => [...(hingedDoor.value?.hinges.positions || [])]
function setHingePos(i, v) {
  if (!Number.isFinite(v)) return
  const list = hingePositions()
  list[i] = v
  setHinge({ positions: list })
}
function moveHinge(i, d) { setHingePos(i, hingePositions()[i] + d) }
function removeHinge(i) { const list = hingePositions(); list.splice(i, 1); setHinge({ positions: list }) }
function addHinge() {
  // Una más en el medio del tramo más largo entre bisagras.
  const list = hingePositions().sort((a, b) => a - b)
  let best = 0
  for (let k = 1; k < list.length; k++) if (list[k] - list[k - 1] > list[best + 1] - list[best]) best = k - 1
  list.splice(best + 1, 0, Math.round((list[best] + list[best + 1]) / 2))
  setHinge({ positions: list })
}
// Tirador para todo el proyecto (puertas, cajones o ambos).
const handleAllScope = ref('all')
const handleAllMsg = ref('')
const HANDLE_NAMES = { none: 'sin tirador', boton: 'botón', barra: 'barra', perfil_placa: 'perfil p/ placa', perfil_versatile: 'perfil Versatile', gola: 'gola', gola_vertical: 'perfil U', unera: 'uñera', calado: 'calado' }
function applyHandleAll() {
  const h = { ...handleCfg.value }
  const n = project.applyHandleAll(h, handleAllScope.value)
  const what = { all: 'puertas y cajones', doors: 'puertas', drawers: 'cajones' }[handleAllScope.value]
  handleAllMsg.value = `Listo: ${what} con ${HANDLE_NAMES[h.type] || h.type} en ${n} mueble${n === 1 ? '' : 's'} (y en los nuevos).`
  setTimeout(() => { handleAllMsg.value = '' }, 6000)
}
// Montaje de frentes para todo el proyecto (puertas, cajones o ambos).
const frontAllScope = ref('all')
const frontAllMsg = ref('')
function applyFrontAll() {
  const f = frontCfg.value
  const n = project.applyFrontMountAll({ mount: f.mount, overlay: f.overlay, gap: f.gap }, frontAllScope.value)
  const what = { all: 'puertas y cajones', doors: 'puertas', drawers: 'cajones' }[frontAllScope.value]
  frontAllMsg.value = `Listo: ${what} ${f.mount === 'outside' ? 'exteriores' : 'embutidos'} en ${n} mueble${n === 1 ? '' : 's'} (y en los nuevos).`
  setTimeout(() => { frontAllMsg.value = '' }, 6000)
}
// Patas regulables: al ponerlas (o cambiar su alto) el mueble crece lo mismo, así el
// cuerpo conserva su altura; al sacarlas, vuelve a la del cuerpo.
function setAdjLegs(on, height) {
  const st = mod.value.structure
  const prev = st.legs?.enabled ? (st.legs.height ?? 100) : 0
  const next = on ? (height ?? st.legs?.height ?? 100) : 0
  project.updateSelectedStructure({ legs: on ? { enabled: true, height: next } : undefined })
  if (next !== prev) project.updateSelectedParams({ height: mod.value.parameters.height + next - prev })
}
// Recubrimiento externo (structure.cladding, ver claddingOf en ModuleTemplate.js).
const CLAD_SIDES = [{ key: 'left', label: 'Izquierda' }, { key: 'right', label: 'Derecha' }, { key: 'top', label: 'Arriba' }, { key: 'bottom', label: 'Abajo' }]
const canClad = computed(() => {
  const st = mod.value?.structure || {}
  return !mod.value?.isWall && !isSingle.value && !isTable.value && !st.island && !st.countertop && !st.plinth_frame && !st.corner
})
const cladCfg = computed(() => mod.value?.structure.cladding || {})
const cladOn = computed(() => CLAD_SIDES.some((s) => cladCfg.value[s.key]))
function setCladding(partial) {
  project.updateSelectedStructure({ cladding: { ...cladCfg.value, ...partial } })
}
function setCladBoard(code) {
  const m = catalog.materials.find((x) => x.code === code)
  setCladding({ material_id: m ? m.code : null, thickness: m ? +(m.thickness_mm || 18) : null })
}
// Montaje de frentes en una sola opción: puertas (según la bisagra) o cajones.
const frontKind = computed(() => (compType.value === 'drawers' ? 'drawers' : 'doors'))
const frontChoice = computed(() => (frontCfg.value.mount === 'inside' ? 'inside' : frontCfg.value.overlay || 'half'))
function setFrontChoice(v) {
  setFront(v === 'inside' ? { mount: 'inside' } : { mount: 'outside', overlay: v })
}
const FRONT_TIPS = {
  flush: 'El frente tapa todo el canto del lateral (bisagra recta / codo 0).',
  half: 'El frente tapa la mitad del canto del lateral: deja lugar al frente del mueble de al lado (bisagra curva / codo 9).',
  inside: 'El frente va dentro del mueble, entre los laterales, con su separación del borde (bisagra superacodada / codo 18).',
  custom: 'El frente va por fuera, con la separación del borde que elijas.'
}
function setFront(partial) {
  const next = { front: { ...frontCfg.value, ...partial } }
  // Esquinero (en L o diamante): el montaje elegido vale también para sus puertas.
  if (partial.mount && mod.value.structure.corner) next.corner = { ...mod.value.structure.corner, door_mount: partial.mount }
  project.updateSelectedStructure(next)
}
// Y al revés: el montaje propio del esquinero también es el del mueble.
function setCornerMount(v) {
  project.updateSelectedStructure({ corner: { ...mod.value.structure.corner, door_mount: v }, front: { ...frontCfg.value, mount: v } })
}

function setPedestal(partial) {
  project.updateSelectedStructure({ pedestal: { ...mod.value.structure.pedestal, ...partial } })
}
// Escritorio: poner, cambiar de lado o sacar la cajonera.
function setDeskPedestal(side) {
  if (!side) return project.updateSelectedStructure({ pedestal: null })
  const cur = mod.value.structure.pedestal
  project.updateSelectedStructure({ pedestal: { drawers: 3, width: 400, ...(cur || {}), side } })
}

function setCorner(partial) {
  project.updateSelectedStructure({ corner: { ...mod.value.structure.corner, ...partial } })
}
// Separadores del diamante, uno por lado: se apagan como cualquier pieza eliminada
// (structure.removed), así "Eliminar esta pieza" y esta casilla son lo mismo.
const fillerName = (side) => `Separador lateral ${side}`
const fillerOn = (side) => mod.value?.structure.corner?.fillers !== false && !(mod.value?.structure.removed || []).includes(fillerName(side))
function setFiller(side, on) {
  const removed = new Set(mod.value.structure.removed || [])
  if (on) removed.delete(fillerName(side))
  else removed.add(fillerName(side))
  const corner = { ...mod.value.structure.corner }
  if (on && corner.fillers === false) {
    // Venía todo apagado: se prende solo este lado.
    corner.fillers = true
    removed.add(fillerName(side === 'A' ? 'B' : 'A'))
  }
  project.updateSelectedStructure({ removed: [...removed], corner })
  project.settleModule?.(mod.value.id)
}

function setIsland(partial) {
  project.updateSelectedStructure({ island: { ...(mod.value.structure.island || {}), ...partial } })
}
function setLegs(partial) {
  project.updateSelectedStructure({ legs: { ...legsCfg.value, ...partial } })
}

function setHandle(partial) {
  setFront({ handle: { ...handleCfg.value, ...partial } })
}

// --- Posición del tirador: vista previa sobre un frente de referencia ---
// (la pieza elegida si es un frente; si no, la primera puerta o frente de cajón).
const handleRefFront = computed(() => {
  const isFront = (p) => p && (p.type === 'door' || p.type === 'drawer_front')
  if (isFront(selPiece.value)) return selPiece.value
  return mod.value?.pieces.find(isFront) || null
})
// ¿La medida X del frente de referencia está espejada? (puerta con bisagra a la derecha)
const handleRefMirrored = computed(() => {
  const f = handleRefFront.value
  return handleCfg.value.manual_mirror !== false && f?.type === 'door' && f?.hinge === 'right'
})
const handleManual = computed(() => {
  const f = handleRefFront.value
  const sx = f?.box?.sx || 400
  return { x: handleCfg.value.manual_x ?? sx / 2, y: handleCfg.value.manual_y ?? 40 }
})
const handlePreview = computed(() => {
  const f = handleRefFront.value
  const fsx = f?.box?.sx || 400, fsy = f?.box?.sy || 700
  // Escala a un recuadro de ~150 px de alto (o 220 de ancho), proporcional.
  const k = Math.min(150 / fsy, 220 / fsx)
  const w = fsx * k, h = fsy * k
  const tir = mod.value?.pieces.find((p) => p.type === 'handle' && f && p.name === `Tirador ${f.name}`)
  let hx = w / 2, hy = h * 0.1, hw = 30, hh = 6
  if (tir?.box && f?.box) {
    hx = (tir.box.cx - (f.box.cx - fsx / 2)) * k
    hy = ((f.box.cy + fsy / 2) - tir.box.cy) * k
    hw = Math.max(5, tir.box.sx * k)
    hh = Math.max(5, tir.box.sy * k)
  }
  return { w, h, hx, hy, hw, hh, k, fsx, fsy, name: f?.name || 'un frente' }
})
function onHandlePosition(pos) {
  if (pos === 'manual' && handleCfg.value.manual_x == null) {
    // Arranca donde está ahora el tirador (así no salta).
    const p = handlePreview.value
    const x = p.hx / p.k
    setHandle({ position: 'manual', manual_x: Math.round(handleRefMirrored.value ? p.fsx - x : x), manual_y: Math.round(p.hy / p.k), manual_vertical: p.hh > p.hw })
    return
  }
  setHandle({ position: pos })
}
function onHandlePickClick(ev) {
  const svg = ev.currentTarget
  const r = svg.getBoundingClientRect()
  const p = handlePreview.value
  const x = ((ev.clientX - r.left) / r.width) * p.fsx
  const y = ((ev.clientY - r.top) / r.height) * p.fsy
  const manual = handleCfg.value.position === 'manual' ? {} : { manual_vertical: p.hh > p.hw }
  setHandle({ position: 'manual', ...manual, manual_x: Math.round(handleRefMirrored.value ? p.fsx - x : x), manual_y: Math.round(y) })
}

// Calado: valores efectivos (con los de fábrica) y estilos de un clic.
const caladoCfg = computed(() => {
  const h = handleCfg.value
  return {
    width: h.calado_width ?? CALADO_DEFAULTS.width,
    height: h.calado_height ?? CALADO_DEFAULTS.height,
    edge: h.calado_edge || CALADO_DEFAULTS.edge,
    align: h.calado_align || CALADO_DEFAULTS.align,
    slant: h.calado_slant ?? CALADO_DEFAULTS.slant,
    radius: h.calado_radius ?? CALADO_DEFAULTS.radius
  }
})
const caladoHorizontal = computed(() => caladoCfg.value.edge === 'top' || caladoCfg.value.edge === 'bottom')
const CALADO_STYLES = [
  { key: 'recto', label: 'Recto', values: { calado_align: 'center', calado_width: 150, calado_height: 25, calado_slant: 0, calado_radius: 3 } },
  { key: 'inclinado', label: 'Inclinado', values: { calado_align: 'center', calado_width: 160, calado_height: 25, calado_slant: 30, calado_radius: 4 } },
  { key: 'curvo', label: 'Curvo', values: { calado_align: 'center', calado_width: 260, calado_height: 25, calado_slant: 45, calado_radius: 25 } },
  { key: 'borde', label: 'Hasta el borde', values: { calado_align: 'end', calado_width: 300, calado_height: 22, calado_slant: 45, calado_radius: 6 } }
]
const caladoStyleOn = (st) => {
  const c = caladoCfg.value
  const v = st.values
  return c.align === v.calado_align && c.width === v.calado_width && c.height === v.calado_height && c.slant === v.calado_slant && c.radius === v.calado_radius
}
// Tirador / Tipo de cajón: el calado es el agarre del frente, así que al
// elegirlo se apagan push open y el corte a 45° (que lo anulaban).
function onHandleType(type) {
  const handle = { ...handleCfg.value, type }
  if (type === 'calado') {
    project.updateSelectedStructure({ front: { ...frontCfg.value, handle }, drawer_push_open: false, drawer_bevel: false })
  } else {
    setFront({ handle })
  }
}
const drawerType = computed(() => {
  const st = mod.value?.structure || {}
  if (st.drawer_push_open) return 'push'
  if (st.drawer_bevel) return 'bevel'
  return handleCfg.value.type === 'calado' ? 'calado' : 'handle'
})
function setDrawerType(v) {
  const handle = { ...handleCfg.value }
  if (v === 'calado') handle.type = 'calado'
  else if (v === 'handle' && handle.type === 'calado') handle.type = 'barra'
  project.updateSelectedStructure({
    drawer_push_open: v === 'push',
    drawer_bevel: v === 'bevel',
    front: { ...frontCfg.value, handle }
  })
}

function setBanding(partial) {
  const name = selPiece.value.name
  // Siempre con el tapacanto de trabajo (salvo que se pase otro explícito).
  const cfg = { ...bandCfg.value, canto_id: workCantoId.value || bandCfg.value.canto_id, ...partial }
  // Copia los datos del canto elegido junto a su id: si al abrir el proyecto el
  // canto todavía no está en el catálogo cargado (u otro navegador), el mueble
  // igual conserva su canto en vez de quedar sin él.
  const canto = catalog.cantos.find((c) => c.id === cfg.canto_id)
  if (canto) Object.assign(cfg, { thickness: canto.thickness, color: canto.color, name: canto.name, profile: canto.profile || 'flat' })
  project.updateSelectedStructure({
    banding_overrides: { ...(mod.value.structure.banding_overrides || {}), [name]: cfg }
  })
}

// Veta por pieza: se guarda por nombre en structure.grain_overrides (sobrevive
// a regenerar el mueble); vacío = volver a la del mueble.
function setPieceGrain(value) {
  const overrides = { ...(mod.value.structure.grain_overrides || {}) }
  if (value) overrides[selPiece.value.name] = value
  else delete overrides[selPiece.value.name]
  project.updateSelectedStructure({ grain_overrides: overrides })
}

function toggleSide(side) {
  const cur = bandShown.value
  const sides = cur.includes(side) ? cur.filter((s) => s !== side) : [...cur, side]
  setBanding({ sides, sides_mode: 'custom' })
}

let cornerRafId = null
let pendingCorner = null
function setCornerRadius(key, value) {
  pendingCorner = { key, value }
  if (cornerRafId !== null) return
  cornerRafId = requestAnimationFrame(() => {
    const { key: k, value: v } = pendingCorner
    if (isMultiSelect.value) {
      project.applyCornerRadiusToMultiSelection(k, v)
    } else {
      const name = selPiece.value.name
      const cfg = { corner_radii: { ...shapeCfg.value.corner_radii, [k]: v } }
      project.updateSelectedStructure({
        shape_overrides: { ...(mod.value.structure.shape_overrides || {}), [name]: cfg }
      })
    }
    cornerRafId = null
  })
}

async function createCanto() {
  if (!ncName.value.trim()) return
  const canto = await catalog.addCanto({ name: `${ncName.value.trim()} ${ncTh.value}mm`, thickness: ncTh.value, color: ncColor.value, profile: ncProfile.value })
  ncName.value = ''
  if (selPiece.value) setBanding({ canto_id: canto.id })
}

// Textura del módulo: imagen chica convertida a dataURL, solo para el 3D
function onTexture(event) {
  const file = event.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => project.updateSelectedParams({ custom_texture: reader.result })
  reader.readAsDataURL(file)
  event.target.value = ''
}

function setSpacePosition(mmValue) {
  const p = selPiece.value
  if (!p?.space_path) return
  const mm = +mmValue
  const { start, size } = p.space_range
  const clampedMm = Math.min(Math.max(mm, start + 50), start + size - 50)
  const ratio = (clampedMm - start) / size
  project.updateSpaceSplitRatio(mod.value.id, p.space_path, ratio)
}

function saveAsTemplate() {
  const name = prompt('Nombre del módulo personalizado:', mod.value.name)
  if (!name) return
  catalog.saveCustomTemplate({
    id: `custom-${Date.now()}`,
    name,
    category: 'Custom',
    defaults: JSON.parse(JSON.stringify(mod.value.parameters)),
    structure: JSON.parse(JSON.stringify(mod.value.structure))
  })
}

watch(() => project.focusShapeSignal, () => {
  if (!selPiece.value) return
  // tecla C: abrir la sección Forma (queda recordada abierta) y llevarla a la vista
  nextTick(() => {
    if (formaSectionRef.value) formaSectionRef.value.open = true
    formaSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
})
</script>

<style scoped>

/* Candado: bloquea mover/rotar/estirar/borrar */
.lock-btn {
  flex-shrink: 0; width: 42px; height: 42px; border-radius: 8px; cursor: pointer; font-size: 1.15rem;
  border: 1px solid var(--su-border); background: var(--su-panel-2);
}
.lock-btn.on { background: #fff4d6; border-color: #e0a800; }
.lock-note { font-size: 0.72rem; color: #8a6d00; background: #fff4d6; border-radius: 6px; padding: 5px 8px; }
.piece-lock { flex-shrink: 0; border: none; background: none; cursor: pointer; font-size: 0.85rem; opacity: 0.35; padding: 2px 4px; }
.piece-lock.on, .piece-lock:hover { opacity: 1; }
.drawer-heights { display: flex; flex-direction: column; gap: 4px; margin: 4px 0 8px; }
.dh-title { font-size: 0.75rem; color: var(--su-text-dim); }
.range-row span { display: flex; justify-content: space-between; }
.dh-row { display: flex; align-items: center; gap: 8px; }
.dh-row input { width: 70px; }
.dh-note { font-size: 0.78rem; color: var(--su-text-dim); line-height: 1.3; }
/* Campo + botones de medida rápida: juntos entre sí y separados del campo siguiente. */
.field { display: flex; flex-direction: column; gap: 6px; }
/* Columnas iguales que ocupan justo el ancho del panel: nunca se salen del borde. */
.gap-presets { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; }
.gap-presets button {
  min-width: 0; min-height: 32px; padding: 4px 2px; font-size: 0.72rem; cursor: pointer; border-radius: 6px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  background: var(--su-panel); border: 1px solid var(--su-border); color: var(--su-text);
}
.gap-presets button:hover { border-color: var(--su-accent); }
.gap-presets button.on { border-color: var(--su-accent); color: var(--su-accent); background: var(--su-accent-soft); }
.banding h4.sub, .dd h4.sub { margin: 12px 0 0; font-size: 0.8rem; color: var(--su-text); }
.dh-sub { padding-left: 10px; color: var(--su-text-dim); }
.dh-pct { color: var(--su-text-dim); font-size: 0.75rem; }
.dh-reset { align-self: flex-start; padding: 3px 10px; border: 1px solid var(--su-border); border-radius: 6px; background: var(--su-panel-2); color: var(--su-text); cursor: pointer; font-size: 0.75rem; }
.panel {
  position: absolute; right: 0; top: 0; bottom: 0; z-index: var(--su-z-tray);
  width: 260px; padding: 12px; overflow-y: auto;
  background: var(--su-panel); border-left: 1px solid var(--su-border); color: var(--su-text);
  display: flex; flex-direction: column; gap: 10px;
  box-shadow: var(--su-shadow-float);
}
.panel.empty { color: var(--su-text-faint); font-size: 0.85rem; gap: 14px; }
.panel-toggle { display: none; }
@media (max-width: 1024px) {
  .panel-toggle {
    display: flex; align-items: center; justify-content: center;
    position: absolute; top: 12px; right: 12px; z-index: 45;
    width: 44px; height: 44px; border-radius: 50%; border: none;
    background: var(--su-accent); color: #fff; font-size: 1.1rem; box-shadow: var(--su-shadow);
  }
  .panel-backdrop { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.35); z-index: 40; }
  .panel {
    position: absolute; top: 64px; right: 12px; bottom: 12px; z-index: 44;
    width: min(72vw, 280px); border-radius: 14px; border-left: none;
    transform: translateX(calc(100% + 24px)); transition: transform 0.2s ease;
    box-shadow: var(--su-shadow-float);
  }
  .panel.open { transform: translateX(0); }
  input, select { min-height: var(--su-tap); }
  .gap-presets button { min-height: 38px; }
}
@media (max-width: 420px) {
  .panel { width: min(80vw, 240px); }
}
.tip { color: var(--su-text-dim); font-size: 0.75rem; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.head h3 { flex: 1; min-width: 0; overflow-wrap: anywhere; }
/* Rojo con la X blanca y grande: que se vea a simple vista que el panel se cierra */
.close {
  flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  width: 42px; height: 42px;
  background: var(--su-danger); border: none; border-radius: 8px;
  color: #fff; font-size: 1.5rem; font-weight: 700; line-height: 1; cursor: pointer;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
  transition: filter 0.15s ease, transform 0.15s ease;
}
.close:hover { filter: brightness(1.12); transform: scale(1.06); }
.close:active { transform: scale(0.96); }
h3 { font-size: 1rem; color: var(--su-text); }
h4 { font-size: 0.8rem; color: var(--su-text-dim); margin-bottom: 4px; }
label { display: flex; flex-direction: column; gap: 3px; font-size: 0.82rem; color: var(--su-text-dim); }
input, select {
  background: var(--su-panel); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); padding: 8px; font-size: 0.9rem; min-height: 40px;
}
input:focus, select:focus { border-color: var(--su-accent); outline: none; }
.dd {
  border: 1px solid var(--su-border); border-radius: 8px; padding: 8px;
  display: flex; flex-direction: column; gap: 8px; font-size: 0.75rem; color: var(--su-text-dim);
}
.sdot { display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 50%; background: var(--dot); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dot) 25%, transparent); vertical-align: middle; flex: none; }
.dd summary {
  cursor: pointer; color: var(--su-text); font-weight: 700; letter-spacing: -0.01em;
  font-size: clamp(0.9rem, 0.82rem + 0.25vw, 1rem); line-height: 1.25; padding: 4px 0;
  overflow-wrap: anywhere;
}
.rot-row { display: flex; align-items: center; gap: 4px; }
.rot-label { font-size: 0.72rem; color: var(--su-text-dim); width: 40px; }
.rot {
  padding: 4px 6px; min-height: 32px; background: var(--su-panel-2); border: 1px solid var(--su-border);
  border-radius: 6px; color: var(--su-text); font-size: 0.68rem; cursor: pointer;
}
.rot:hover { border-color: var(--su-accent); }
.rot-free { width: 54px; min-height: 32px; padding: 4px 6px; }
.color-row .color-inputs { display: flex; gap: 6px; align-items: center; }
.color-inputs input[type='color'] { width: 48px; min-height: 34px; padding: 2px; cursor: pointer; }
.clear-color {
  padding: 5px 8px; background: transparent; border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); font-size: 0.68rem; cursor: pointer;
}
.file-input { font-size: 0.68rem; max-width: 150px; padding: 6px; }
.canto-select { display: flex; gap: 6px; align-items: center; }
.canto-select select { flex: 1; }
.canto-swatch { width: 22px; height: 22px; border-radius: 5px; border: 1px solid var(--su-border-strong); flex-shrink: 0; }
.canto-swatch.sm { width: 12px; height: 12px; border-radius: 3px; }
.bulk-row { display: flex; flex-direction: column; gap: 4px; }
.bulk-btn {
  min-height: 34px; padding: 6px 10px; border-radius: 8px; cursor: pointer; text-align: left;
  background: var(--su-accent-soft); border: 1px solid var(--su-accent); color: var(--su-accent); font-size: 0.75rem; font-weight: 600;
}
.bulk-btn:hover { background: var(--su-accent); color: #fff; }
.bulk-state { display: flex; align-items: center; gap: 6px; font-size: 0.7rem; color: var(--su-text-dim); }
.bulk-x { margin-left: auto; border: none; background: none; color: var(--su-text-faint); cursor: pointer; font-size: 0.8rem; }
.bulk-x:hover { color: var(--su-danger); }
.bulk-label { font-size: 0.72rem; font-weight: 600; color: var(--su-text-dim); }
.apply-to { display: flex; flex-direction: column; gap: 4px; }
.apply-label { font-size: 0.72rem; font-weight: 600; color: var(--su-text-dim); }
.apply-to .gap-presets { grid-auto-flow: row; grid-template-columns: 1fr 1fr; }
.new-canto { font-size: 0.72rem; color: var(--su-text-dim); }
.new-canto summary { cursor: pointer; padding: 2px 0; }
.new-canto input, .new-canto select { width: 100%; margin-top: 5px; }
.nc-row { display: flex; gap: 5px; align-items: center; }
.nc-row select { flex: 1; margin-top: 5px; }
.nc-row input[type='color'] { width: 44px; min-height: 34px; padding: 2px; }
.nc-row button {
  padding: 6px 10px; min-height: 34px; margin-top: 5px; background: var(--su-accent);
  border: none; border-radius: 6px; color: #fff; font-size: 0.72rem; cursor: pointer;
}
.open-btn {
  padding: 8px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); font-size: 0.75rem; cursor: pointer;
}
.open-btn:hover { border-color: var(--su-accent); }
.banding { border: 1px solid var(--su-border); border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 8px; }
.sides { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.grain-row { display: flex; flex-direction: column; gap: 4px; font-size: 0.78rem; }
.add {
  padding: 8px 6px; min-height: 40px; cursor: pointer; text-align: center;
  background: var(--su-accent); border: none; border-radius: 6px; color: #fff; font-size: 0.72rem;
}
.add:hover { opacity: 0.9; }
.shape-section { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--su-border); }
.corner-grid { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
.corner-row { display: flex; flex-direction: row; align-items: center; gap: 8px; font-size: 0.78rem; color: var(--su-text); }
.corner-row input[type="range"] { flex: 1; min-width: 0; }
.corner-pct { font-size: 0.72rem; color: var(--su-text-dim); }
.chk { flex-direction: row; align-items: center; gap: 6px; font-size: 0.72rem; min-height: var(--su-tap); }
.dim-pair { display: flex; gap: 6px; }
.led-target { display: flex; flex-direction: column; gap: 6px; padding: 8px 0; border-top: 1px solid var(--su-border); }
.led-target:first-of-type { border-top: none; }
.led-warn { margin: 0; font-size: 0.72rem; color: var(--su-danger); }
.dim-pair input { flex: 1; min-width: 0; }
.chk input { min-height: auto; width: 15px; height: 15px; }
.cut-info { color: var(--su-text-faint); font-size: 0.7rem; }
.hint-inline { color: var(--su-text-faint); font-size: 0.72rem; font-weight: 400; }
.mini-delete {
  padding: 8px; background: transparent; border: 1px solid var(--su-danger); border-radius: 6px;
  color: var(--su-danger); font-size: 0.72rem; cursor: pointer;
}
.restore {
  padding: 8px; background: var(--su-panel-2); border: 1px solid var(--su-border); border-radius: 6px;
  color: var(--su-text); font-size: 0.72rem; cursor: pointer;
}
.pieces { display: flex; flex-direction: column; }
.piece-row {
  display: flex; justify-content: space-between; gap: 6px;
  font-size: 0.72rem; color: var(--su-text); padding: 3px 4px;
  border-bottom: 1px solid var(--su-border); cursor: pointer; border-radius: 4px;
}
.piece-row:hover { background: var(--su-panel-2); }
.piece-row.selected { background: var(--su-accent-soft); color: var(--su-accent); }
.band-tag {
  margin-left: 5px; background: var(--su-accent-soft); color: var(--su-accent); font-size: 0.6rem;
  padding: 1px 4px; border-radius: 4px;
}
.piece-dims { color: var(--su-text-faint); white-space: nowrap; }
.duplicate {
  margin-top: 4px; padding: 10px; min-height: 44px; cursor: pointer;
  background: var(--su-panel); border: 1px solid var(--su-border); color: var(--su-text); border-radius: 8px;
}
.duplicate:hover { border-color: var(--su-accent); }
.save-template {
  padding: 10px; min-height: 44px; cursor: pointer;
  background: var(--su-panel); color: var(--su-text); border: 1px solid var(--su-border); border-radius: 8px;
}
.save-template:hover { border-color: var(--su-accent); }
.delete {
  padding: 10px; min-height: 44px;
  background: transparent; color: var(--su-danger); border: 1px solid var(--su-danger); border-radius: 8px; cursor: pointer;
}
.delete:hover { opacity: 0.85; }
.front-all { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; padding: 8px; border: 1px dashed var(--su-border-strong); border-radius: var(--su-radius); }
.front-all-title { font-size: 0.78rem; font-weight: 700; color: var(--su-text); }
.hinge-box { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; padding: 8px; border: 1px solid var(--su-border); border-radius: var(--su-radius); background: var(--su-panel-2); }
.hinge-row { display: flex; gap: 6px; }
.hinge-row > label { flex: 1; min-width: 0; }

/* Capas (pestañas que filtran las secciones). */
.layers { display: flex; flex-wrap: wrap; gap: 4px; }
.layer { padding: 4px 9px; border: 1px solid var(--su-border); border-radius: 999px; background: var(--su-panel-2); color: var(--su-text-dim); font-size: 0.7rem; cursor: pointer; }
.layer.on { background: var(--su-accent-soft); border-color: var(--su-accent); color: var(--su-text); font-weight: 600; }

/* ---- Interfaz Pro: mismo estilo que el Navegador de la izquierda ---- */
.panel.pro { width: 316px; padding: 0; gap: 0; background: var(--pro-nav, var(--su-panel)); box-shadow: none; font-size: 13px; }
.rp-top { display: flex; flex-direction: column; gap: 10px; }
.panel.pro .rp-top { position: sticky; top: 0; z-index: 3; gap: 0; background: var(--pro-nav, var(--su-panel)); border-bottom: 1px solid var(--su-border); }
.panel.pro .head { padding: 10px 12px 8px; }
.panel.pro .head h3 { font-size: 14.5px; font-weight: 700; line-height: 1.25; }
.panel.pro .head h3::before { content: 'PROPIEDADES'; display: block; font-size: 10.5px; font-weight: 700; letter-spacing: .1em; color: var(--su-text-faint); margin-bottom: 2px; }
.panel.pro .lock-btn, .panel.pro .close { width: 28px; height: 28px; font-size: 13px; border-radius: 5px; box-shadow: none; }
.panel.pro .close { background: transparent; color: var(--su-text-dim); border: 1px solid var(--su-border); font-size: 14px; }
.panel.pro .close:hover { background: var(--su-danger); color: #fff; transform: none; }
.panel.pro .lock-note { margin: 8px 12px 0; }
.panel.pro .layers { gap: 0; flex-wrap: nowrap; overflow-x: auto; padding: 0 6px; border-top: 1px solid var(--su-border); }
.panel.pro .layer { flex: 1 1 auto; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; padding: 8px 4px 6px; font-size: 11.5px; font-weight: 600; }
.panel.pro .layer.on { border-bottom-color: var(--su-accent); background: none; color: var(--su-text); }
.panel.pro .dd { border: 0; border-bottom: 1px solid var(--su-border); border-radius: 0; padding: 0 12px 10px; gap: 8px; font-size: 13px; }
.panel.pro .dd:not([open]) { padding-bottom: 0; }
.panel.pro .dd > summary { list-style: none; display: flex; align-items: center; gap: 6px; margin: 0 -12px; padding: 9px 12px 7px;
  font-size: 11.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--su-text-dim); }
.panel.pro .dd > summary::-webkit-details-marker { display: none; }
.panel.pro .dd > summary::before { content: '▸'; font-size: 10px; color: var(--su-text-faint); width: 10px; }
.panel.pro .dd[open] > summary::before { content: '▾'; }
.panel.pro .dd > summary:hover { background: var(--su-panel-2); color: var(--su-text); }
/* Etiqueta a la izquierda y valor a la derecha, en una sola línea. */
.panel.pro label:has(> input:not([type='checkbox']):not([type='radio']):not([type='color']):not([type='file']):not([type='range'])),
.panel.pro label:has(> select) {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); align-items: center; gap: 8px; font-size: 13px; color: var(--su-text-dim);
}
.panel.pro input, .panel.pro select { min-height: 30px; height: 30px; padding: 3px 7px; font-size: 13px; border-radius: 4px; background: var(--su-bg); border-color: var(--su-border-strong); }
.panel.pro input[type='number'] { font-family: ui-monospace, 'JetBrains Mono', monospace; text-align: right; }
.panel.pro textarea { font-size: 13px; }
.panel.pro .rot-row { gap: 3px; }
.panel.pro .rot { min-height: 26px; padding: 2px 6px; }
.panel.pro .rot-free { width: 52px; min-height: 26px; height: 26px; }
.panel.pro .add { min-height: 30px; padding: 6px 8px; font-size: 12.5px; border-radius: 5px; }
.panel.pro .gap-presets button { min-height: 26px; font-size: 12px; }
.panel.pro .bulk-btn, .panel.pro .open-btn { min-height: 28px; padding: 5px 8px; font-size: 12.5px; }
.panel.pro .dd h4.sub, .panel.pro h4 { font-size: 11.5px; letter-spacing: .06em; text-transform: uppercase; color: var(--su-text-faint); }
.panel.pro .dh-note, .panel.pro .tip, .panel.pro .hint-inline { font-size: 12px; color: var(--su-text-faint); line-height: 1.4; }
.panel.pro .hinge-box, .panel.pro .front-all { background: var(--su-panel); }
.panel.pro .hinge-row { flex-direction: column; }
.hinge-pos { display: flex; flex-direction: column; gap: 4px; }
.hp-title { font-size: 0.72rem; color: var(--su-text-dim); }
.hp-row { display: flex; align-items: center; gap: 4px; }
.hp-row input { flex: 1; min-width: 0; text-align: right; }
.hp-n { width: 16px; font-size: 0.72rem; color: var(--su-text-faint); text-align: center; }
.hp-btn { min-width: 30px; min-height: 30px; padding: 0 6px; border: 1px solid var(--su-border); border-radius: 5px; background: var(--su-panel-2); color: var(--su-text); cursor: pointer; font-size: 0.75rem; }
.hp-btn:hover { border-color: var(--su-accent); }
.hp-btn.x { color: var(--su-danger); }
.hp-btn.wide { flex: 1; }
.hp-acts { display: flex; gap: 4px; }
.check-row { flex-direction: row !important; align-items: center; gap: 8px !important; color: var(--su-text); }
.clad-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; }
/* Posición del tirador: mini frente clickeable */
.grain-box { display: flex; flex-direction: column; gap: 4px; padding: 8px; border: 1px solid var(--su-border); border-radius: 6px; }
.grain-box.wood { border-color: #b7864b; background: color-mix(in srgb, #b7864b 10%, transparent); }
.band-presets { grid-auto-flow: row; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.band-paint { display: flex; align-items: center; gap: 10px; }
.band-paint svg { flex-shrink: 0; overflow: visible; }
.bp-face { fill: var(--su-panel-2); stroke: var(--su-border); stroke-width: 1; }
.bp-edge { stroke: var(--su-border-strong); stroke-width: 7; stroke-linecap: round; cursor: pointer; opacity: 0.5; }
.bp-edge:hover { opacity: 0.9; }
.bp-edge.on { opacity: 1; }
.band-paint .sides { display: grid; grid-template-columns: 1fr 1fr; gap: 0 6px; }
.band-scope { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.band-scope button { min-height: 30px; padding: 4px 6px; border: 1px solid var(--su-border); border-radius: 6px; background: var(--su-panel); color: var(--su-text); cursor: pointer; font-size: inherit; line-height: 1.2; }
.band-scope button:hover { border-color: var(--su-accent); color: var(--su-accent); }
.band-scope button:first-child { grid-column: 1 / -1; }
.link-btn { border: none; background: none; padding: 0; color: var(--su-accent); cursor: pointer; font-size: inherit; text-decoration: underline; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.handle-pick { display: flex; flex-direction: column; align-items: center; gap: 4px; }
.handle-pick-svg { max-width: 220px; max-height: 150px; width: auto; height: auto; overflow: visible; }
.handle-pick-svg.manual { cursor: crosshair; }
.hpk-front { fill: var(--su-panel-2); stroke: var(--su-border-strong); stroke-width: 1.5; }
.handle-pick-svg.manual .hpk-front:hover { stroke: var(--su-accent); }
.hpk-handle { fill: var(--su-accent); }
.handle-xy { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.panel.pro .handle-xy label { display: flex; flex-direction: column; align-items: stretch; gap: 3px; }
.piece-size { margin: 8px 0; padding: 8px; border: 1px solid var(--su-border); border-radius: var(--su-radius); background: var(--su-panel-2); }
.ps-title { margin: 0 0 6px; font-size: 0.76rem; font-weight: 700; display: flex; align-items: center; gap: 6px; }
.ps-badge { font-size: 0.66rem; font-weight: 700; padding: 1px 6px; border-radius: 999px; background: var(--su-accent-soft); color: var(--su-accent); }
.ps-sub { margin: 6px 0 4px; font-size: 0.7rem; color: var(--su-text-dim); }
.ps-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.ps-field { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 0.72rem; color: var(--su-text-dim); }
.ps-field input, .panel.pro .ps-field input { width: 100%; min-width: 0; box-sizing: border-box; padding: 3px 6px; }
.ps-grid input { width: 100%; box-sizing: border-box; }
.ps-hint { margin: 6px 0 0; font-size: 0.66rem; color: var(--su-text-faint); line-height: 1.3; }
.ps-reset { margin-top: 6px; width: 100%; }
</style>
