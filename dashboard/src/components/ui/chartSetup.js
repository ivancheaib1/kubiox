// Solo las piezas de Chart.js que usan los gráficos del panel (línea, barras y
// dona). Importadas por nombre para que el empaquetador descarte el resto; este
// módulo se carga a demanda desde KChart.vue (va en su propio archivo).
import {
  Chart, LineController, BarController, DoughnutController, LineElement, BarElement, ArcElement,
  PointElement, CategoryScale, LinearScale, Filler, Tooltip, Legend
} from 'chart.js'

Chart.register(LineController, BarController, DoughnutController, LineElement, BarElement, ArcElement,
  PointElement, CategoryScale, LinearScale, Filler, Tooltip, Legend)
Chart.defaults.font.family = "'Archivo', system-ui, sans-serif"

export { Chart }
