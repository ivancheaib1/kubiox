import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import Landing from '../views/Landing.vue'
import Register from '../views/Register.vue'
import AcceptInvite from '../views/AcceptInvite.vue'
import Login from '../views/Login.vue'
import AdminDashboard from '../views/admin/Dashboard.vue'
import AdminUsers from '../views/admin/Users.vue'
import AdminUserDetail from '../views/admin/UserDetail.vue'
import AdminPlans from '../views/admin/Plans.vue'
import AdminPayments from '../views/admin/Payments.vue'
import AdminInvitations from '../views/admin/Invitations.vue'
import AdminAi from '../views/admin/Ai.vue'
import AdminPartners from '../views/admin/Partners.vue'
import AdminProjects from '../views/admin/Projects.vue'
import PartnersPage from '../views/PartnersPage.vue'
import MyDashboard from '../views/user/MyDashboard.vue'
import MyProjects from '../views/user/MyProjects.vue'
import MyPrices from '../views/user/MyPrices.vue'
import MyClients from '../views/user/MyClients.vue'
import ClientDetail from '../views/user/ClientDetail.vue'
import MyCrm from '../views/user/MyCrm.vue'
import MyTeam from '../views/user/MyTeam.vue'
import TeamMemberActivity from '../views/user/TeamMemberActivity.vue'
import MyPlan from '../views/user/MyPlan.vue'
import MyProfile from '../views/user/MyProfile.vue'
import PaymentHistory from '../views/user/PaymentHistory.vue'
import MyOrders from '../views/user/MyOrders.vue'
import LegalPage from '../views/LegalPage.vue'
// Panel del proveedor aliado (Maveq S.A. u otro partner con pedidos): carga aparte.
const SupplierDashboard = () => import('../views/supplier/SupplierDashboard.vue')
const SupplierOrders = () => import('../views/supplier/SupplierOrders.vue')
const SupplierOrderDetail = () => import('../views/supplier/SupplierOrderDetail.vue')
const SupplierMachining = () => import('../views/supplier/SupplierMachining.vue')
const SupplierProjects = () => import('../views/supplier/SupplierProjects.vue')
const SupplierClients = () => import('../views/supplier/SupplierClients.vue')
const SupplierPrices = () => import('../views/supplier/SupplierPrices.vue')
const SupplierOrderNew = () => import('../views/supplier/SupplierOrderNew.vue')
const SupplierReports = () => import('../views/supplier/SupplierReports.vue')
const SupplierMachines = () => import('../views/supplier/SupplierMachines.vue')
import { LEGAL_PAGES } from '../content/legal.js'

const DEFAULT_TITLE = 'Kubiox — Software de diseño de muebles a medida en 3D para carpinterías'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (to.hash) return { el: to.hash }
    return { top: 0 }
  },
  routes: [
    // Páginas legales (footer): /privacidad, /terminos, /cookies, /reembolso
    ...LEGAL_PAGES.map((p) => ({ path: `/${p.slug}`, name: `legal-${p.slug}`, component: LegalPage, meta: { legal: p.slug, title: `${p.title} — Kubiox` } })),
    { path: '/', name: 'landing', component: Landing },
    { path: '/registro', name: 'register', component: Register },
    { path: '/aceptar-invitacion', name: 'accept-invite', component: AcceptInvite },
    { path: '/login', name: 'login', component: Login },
    { path: '/admin', name: 'admin-dashboard', component: AdminDashboard, meta: { auth: true, admin: true } },
    { path: '/admin/users', name: 'admin-users', component: AdminUsers, meta: { auth: true, admin: true } },
    { path: '/admin/users/:id', name: 'admin-user-detail', component: AdminUserDetail, meta: { auth: true, admin: true } },
    { path: '/admin/projects', name: 'admin-projects', component: AdminProjects, meta: { auth: true, admin: true, title: 'Proyectos — Kubiox Admin' } },
    { path: '/admin/plans', name: 'admin-plans', component: AdminPlans, meta: { auth: true, admin: true } },
    { path: '/admin/payments', name: 'admin-payments', component: AdminPayments, meta: { auth: true, admin: true } },
    { path: '/admin/invitations', name: 'admin-invitations', component: AdminInvitations, meta: { auth: true, admin: true } },
    { path: '/admin/partners', name: 'admin-partners', component: AdminPartners, meta: { auth: true, admin: true, title: 'Partners — Kubiox Admin' } },
    { path: '/admin/partners/:id/precios', name: 'admin-partner-prices', component: SupplierPrices, meta: { auth: true, admin: true, title: 'Lista de precios — Kubiox Admin' } },
    { path: '/partners', name: 'partners', component: PartnersPage, meta: { title: 'Partners — Kubiox' } },
    { path: '/admin/ia', name: 'admin-ai', component: AdminAi, meta: { auth: true, admin: true, title: 'IA — Kubiox Admin' } },
    { path: '/me', name: 'my-dashboard', component: MyDashboard, meta: { auth: true, plan: true } },
    { path: '/me/projects', name: 'my-projects', component: MyProjects, meta: { auth: true, plan: true } },
    { path: '/me/precios', name: 'my-prices', component: MyPrices, meta: { auth: true, plan: true, title: 'Materiales y precios — Kubiox' } },
    { path: '/me/clients', name: 'my-clients', component: MyClients, meta: { auth: true, plan: true } },
    { path: '/me/clients/:id', name: 'my-client-detail', component: ClientDetail, meta: { auth: true, plan: true } },
    { path: '/me/crm', name: 'my-crm', component: MyCrm, meta: { auth: true, plan: true } },
    { path: '/me/team', name: 'my-team', component: MyTeam, meta: { auth: true, plan: true } },
    { path: '/me/team/:id', name: 'team-member-activity', component: TeamMemberActivity, meta: { auth: true, plan: true } },
    { path: '/me/plan', name: 'my-plan', component: MyPlan, meta: { auth: true } },
    { path: '/me/profile', name: 'my-profile', component: MyProfile, meta: { auth: true } },
    { path: '/me/payments', name: 'my-payments', component: PaymentHistory, meta: { auth: true, plan: true } },
    { path: '/me/pedidos', name: 'my-orders', component: MyOrders, meta: { auth: true, plan: true, title: 'Mis pedidos — Kubiox' } },
    { path: '/proveedor', name: 'supplier-dashboard', component: SupplierDashboard, meta: { auth: true, supplier: true, title: 'Proveedor — Kubiox' } },
    { path: '/proveedor/pedidos', name: 'supplier-orders', component: SupplierOrders, meta: { auth: true, supplier: true, title: 'Pedidos — Kubiox' } },
    { path: '/proveedor/pedidos/nuevo', name: 'supplier-order-new', component: SupplierOrderNew, meta: { auth: true, supplier: true, title: 'Nuevo pedido — Kubiox' } },
    { path: '/proveedor/precios', name: 'supplier-prices', component: SupplierPrices, meta: { auth: true, supplier: true, title: 'Precios — Kubiox' } },
    { path: '/proveedor/pedidos/:id', name: 'supplier-order', component: SupplierOrderDetail, meta: { auth: true, supplier: true, title: 'Pedido — Kubiox' } },
    { path: '/proveedor/mecanizacion', name: 'supplier-machining', component: SupplierMachining, meta: { auth: true, supplier: true, title: 'Mecanización — Kubiox' } },
    { path: '/proveedor/proyectos', name: 'supplier-projects', component: SupplierProjects, meta: { auth: true, supplier: true, title: 'Proyectos — Kubiox' } },
    { path: '/proveedor/clientes', name: 'supplier-clients', component: SupplierClients, meta: { auth: true, supplier: true, title: 'Clientes — Kubiox' } },
    { path: '/proveedor/reportes', name: 'supplier-reports', component: SupplierReports, meta: { auth: true, supplier: true, title: 'Reportes — Kubiox' } },
    { path: '/proveedor/maquinas', name: 'supplier-machines', component: SupplierMachines, meta: { auth: true, supplier: true, title: 'Máquinas y exportación — Kubiox' } }
  ]
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (to.meta.auth && !auth.isLoggedIn) return { name: 'login' }
  if (auth.isLoggedIn && !auth.user) {
    try {
      await auth.fetchMe()
    } catch {
      auth.logout()
      if (to.meta.auth) return { name: 'login' }
      return true
    }
  }
  // Proveedor aliado: solo su panel (no tiene taller ni plan).
  const isSupplier = auth.user?.role === 'supplier'
  if (isSupplier && to.meta.auth && !to.meta.supplier) return { name: 'supplier-dashboard' }
  if (to.meta.supplier && !isSupplier) return { name: 'login' }
  if (to.meta.plan && auth.user?.role !== 'admin' && !auth.user?.plan && !auth.user?.team_owner_id) return { name: 'my-plan' }
  const home = isSupplier ? 'supplier-dashboard' : auth.user?.role === 'admin' ? 'admin-dashboard' : ((auth.user?.plan || auth.user?.team_owner_id) ? 'my-dashboard' : 'my-plan')
  if (to.meta.admin && auth.user?.role !== 'admin') return { name: 'my-dashboard' }
  // La landing queda visible aunque esté logueado (para el link "Ver página web"
  // del dashboard); login/registro sí redirigen, no tiene sentido mostrárselos.
  if (['login', 'register'].includes(to.name) && auth.isLoggedIn) return { name: home }
})

router.afterEach((to) => {
  document.title = to.meta.title || DEFAULT_TITLE
})

export default router
