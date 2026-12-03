import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { LoginShell, IdentityStep, PasswordStep } from '../pages/Login'
import ForgotPassword from '../pages/ForgotPassword'
import ProtectedRoute from '../components/ProtectedRoute'
import DashboardLayout from '../layouts/DashboardLayout'
import Dashboard from '../pages/Dashboard'
import Analytics from '../pages/Analytics'
import MyActivity from '../pages/MyActivity'
import ActivityCalendarPage from '../pages/ActivityCalendarPage'
import LeaveRequest from '../pages/LeaveRequest'
import StandardHours from '../pages/StandardHours'
import Regularization from '../pages/Regularization'
import LeaveBalances from '../pages/LeaveBalances'
import LeaveDetails from '../pages/LeaveDetails'
import {
  ClaimHistory,
  CurrentCTC,
  CTCReports,
  FlexiBreakup,
  EmployeePaySlip,
  EmployeeYTDReport,
  EmployeeITComputation,
  SalaryVariance,
} from '../pages/payroll'
import ApiDiagnostics from '../pages/ApiDiagnostics'
import ExpenseClaimRequest from '../pages/ExpenseClaimRequest'
import ExpenseClaimStatus from '../pages/ExpenseClaimStatus'
import ApplyResignation from '../pages/my-request/ApplyResignation'
import ShiftChangeRequest from '../pages/my-request/ShiftChangeRequest'
import RequestMasterChanges from '../pages/my-request/RequestMasterChanges'
import RequestMasterChangesListing from '../pages/my-request/RequestMasterChangesListing'
import OnlineAttendance from '../pages/OnlineAttendance'
import OnlineAttendanceRegularization from '../pages/OnlineAttendanceRegularization'
import AttendanceReport from '../pages/AttendanceReport'
import SlabDetails from '../pages/payroll/SlabDetails'
import MyTeam from '../pages/team/MyTeam'
import TeamLeave from '../pages/team/TeamLeave'
import MyProfile from '../pages/MyProfile'
import Assistant from '../pages/Assistant'
import DashboardV2 from '../pages/v2/DashboardV2'
import InvestmentDeclarationsV2 from '../pages/v2/InvestmentDeclarationsV2'
import DeclareInvestmentsV2 from '../pages/v2/DeclareInvestmentsV2'
import ActualProofSubmissionsV2 from '../pages/v2/ActualProofSubmissionsV2'
import ActualProofFormV2 from '../pages/v2/ActualProofFormV2'
import FlexiPlannerV2 from '../pages/v2/FlexiPlannerV2'
import VPFDeclarationsV2 from '../pages/v2/VPFDeclarationsV2'
import NPSDeclarationsV2 from '../pages/v2/NPSDeclarationsV2'
import VehicleInformationV2 from '../pages/v2/VehicleInformationV2'
import ClaimReimbursementV2 from '../pages/v2/ClaimReimbursementV2'
import NotFound from '../pages/NotFound'

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginShell />}>
          <Route index element={<IdentityStep />} />
          <Route path="password" element={<PasswordStep />} />
        </Route>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/my-profile" element={<MyProfile />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/my-activity" element={<MyActivity />} />
          <Route path="/my-activity/calendar" element={<ActivityCalendarPage />} />
          <Route path="/leave-request" element={<LeaveRequest />} />
          <Route path="/time-attendance/standard-hours" element={<StandardHours />} />
          <Route path="/time-attendance/regularization" element={<Regularization />} />
          <Route path="/leave-balances" element={<LeaveBalances />} />
          <Route path="/leave-details" element={<LeaveDetails />} />
          <Route path="/payroll/investment-declarations" element={<InvestmentDeclarationsV2 />} />
          <Route path="/payroll/declare-investments" element={<DeclareInvestmentsV2 />} />
          <Route path="/payroll/actual-proof" element={<ActualProofSubmissionsV2 />} />
          <Route path="/payroll/actual-proof-form" element={<ActualProofFormV2 />} />
          <Route path="/payroll/flexi-planner" element={<FlexiPlannerV2 />} />
          <Route path="/payroll/vpf-declarations" element={<VPFDeclarationsV2 />} />
          <Route path="/payroll/nps-declarations" element={<NPSDeclarationsV2 />} />
          <Route path="/payroll/vehicle-information" element={<VehicleInformationV2 />} />
          <Route path="/payroll/claim-reimbursement" element={<ClaimReimbursementV2 />} />
          <Route path="/payroll-reports/claim-history" element={<ClaimHistory />} />
          <Route path="/payroll-reports/current-ctc" element={<CurrentCTC />} />
          <Route path="/payroll-reports/ctc-reports" element={<CTCReports />} />
          <Route path="/payroll-reports/flexi-breakup" element={<FlexiBreakup />} />
          <Route path="/payroll-reports/pay-slip" element={<EmployeePaySlip />} />
          <Route path="/payroll-reports/ytd-report" element={<EmployeeYTDReport />} />
          <Route path="/payroll-reports/it-computation" element={<EmployeeITComputation />} />
          <Route path="/payroll-reports/salary-variance" element={<SalaryVariance />} />
          <Route path="/my-request/apply-resignation" element={<ApplyResignation />} />
          <Route path="/my-request/shift-change-request" element={<ShiftChangeRequest />} />
          <Route path="/my-request/request-master-changes" element={<RequestMasterChanges />} />
          <Route path="/my-request/request-master-changes-listing" element={<RequestMasterChangesListing />} />
          <Route path="/online-attendance" element={<OnlineAttendance />} />
          <Route path="/online-attendance/regularization" element={<OnlineAttendanceRegularization />} />
          <Route path="/time-attendance/attendance-report" element={<AttendanceReport />} />
          <Route path="/payroll-reports/slab-details" element={<SlabDetails />} />
          <Route path="/team/my-team" element={<MyTeam />} />
          <Route path="/team/leave-requests" element={<TeamLeave />} />
          <Route path="/expense/claim-request" element={<ExpenseClaimRequest />} />
          <Route path="/expense/claim-status" element={<ExpenseClaimStatus />} />
          <Route path="/dashboard-v2" element={<DashboardV2 />} />
          <Route path="/diagnostics" element={<ApiDiagnostics />} />
        </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}
