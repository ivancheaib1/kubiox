import { createRouter, createWebHistory } from 'vue-router'
import DesignerView from '../views/DesignerView.vue'
// El editor carga de entrada; las otras páginas, recién cuando se abren.
const ProjectsView = () => import('../views/ProjectsView.vue')
const ClientsView = () => import('../views/ClientsView.vue')
const PricesView = () => import('../views/PricesView.vue')

export default createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'designer', component: DesignerView },
    { path: '/proyectos', name: 'projects', component: ProjectsView },
    { path: '/clientes', name: 'clients', component: ClientsView },
    { path: '/precios', name: 'prices', component: PricesView }
  ]
})
