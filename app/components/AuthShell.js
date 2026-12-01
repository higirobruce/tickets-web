/** The page around an account form: the hero wash, with the form centred. */
export default function AuthShell({ children }) {
  return (
    <main className="hero flex-1">
      <div className="page py-12 sm:py-16 flex flex-col items-center gap-4">{children}</div>
    </main>
  );
}
