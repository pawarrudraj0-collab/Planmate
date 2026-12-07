import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PlaceholderPage } from './pages/PlaceholderPage';

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<LandingPage />} />
              <Route
                path="/discover"
                element={
                  <PlaceholderPage
                    title="Discover Plans & People"
                    phase="Phase 2"
                    description="Activity-first discovery by default with an optional People-first mode, filtered across the five approved PlanMate categories."
                  />
                }
              />
              <Route
                path="/plans/new"
                element={
                  <PlaceholderPage
                    title="Create a Plan"
                    phase="Phase 3"
                    description="Structured plan creation with category selection, capacity limits, host approval mode, and transparent base ticket + platform fee pricing."
                  />
                }
              />
              <Route
                path="/plans/:id"
                element={
                  <PlaceholderPage
                    title="Plan Detail"
                    phase="Phase 3"
                    description="Full plan logistics, host profile, atomic capacity status, and strict separation between join requests, accepted participants, and paid bookings."
                  />
                }
              />
              <Route
                path="/dashboard"
                element={
                  <PlaceholderPage
                    title="Dashboard"
                    phase="Phase 4"
                    description="Manage hosted plans, review incoming join requests, track accepted seats vs. paid bookings, and collect post-activity feedback."
                  />
                }
              />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route
                path="/admin"
                element={
                  <PlaceholderPage
                    title="Admin Console"
                    phase="Phase 5"
                    description="Moderation, dispute resolution, and operational oversight for PlanMate hosts and plans."
                  />
                }
              />
              <Route
                path="*"
                element={
                  <PlaceholderPage
                    title="Page Not Found"
                    phase="PlanMate"
                    description="The route you requested does not exist. Return to the landing page or explore plans."
                  />
                }
              />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
