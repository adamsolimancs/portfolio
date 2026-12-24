"use client";

import Link from "next/link";

import EmailReveal from "@/components/EmailReveal";
import { useAuth } from "@/components/auth/useAuth";
import { SERVICES } from "@/lib/services";
import { cn } from "@/lib/utils";

const FOCUS =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-home-accent";
const SOLID = cn(
  "rounded-full bg-home-ink px-5 py-2.5 font-medium text-white transition-colors hover:bg-home-accent-strong",
  FOCUS,
);
const LIGHT = cn(
  "rounded-full bg-white px-5 py-2.5 font-medium transition-colors hover:bg-home-ink hover:text-white",
  FOCUS,
);

const Services = () => {
  const { loading, user } = useAuth();
  const customerLabel =
    user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email;
  const dashboardHref = user ? "/dashboard" : "/sign-in?redirect=%2Fdashboard";

  return (
    <div className="min-h-screen bg-home-sky font-home text-[17px] text-home-ink">
      <div className="mx-auto max-w-[1120px] px-5 pb-20 pt-3.5 lg:px-12 lg:pt-6">
        <header>
          <Link href="/" className={cn("flex w-fit items-center gap-3 rounded-full font-semibold lg:text-[19px]", FOCUS)}>
            <img
              src="/headshot-small.jpg"
              alt=""
              width={46}
              height={46}
              className="h-[38px] w-[38px] shrink-0 rounded-full object-cover object-[50%_34%] lg:h-[46px] lg:w-[46px]"
            />
            Adam Soliman
          </Link>
        </header>

        <main className="pt-14 lg:pt-20">
          <h1 className="text-[42px] font-semibold leading-[1.05] tracking-[-0.03em] lg:text-[60px]">
            Web services
          </h1>
          <p className="mt-5 max-w-[36em] text-[18px] leading-normal lg:text-[20px]">
            I design and develop websites for small to medium businesses, built to be found on
            Google and in AI search.
          </p>

          <div className="mt-8 flex min-h-[46px] flex-wrap items-center gap-3" aria-busy={loading}>
            {user ? (
              <>
                <Link href="/dashboard" className={SOLID}>Open dashboard</Link>
                {customerLabel && <p className="ml-2">Signed in as {customerLabel}</p>}
              </>
            ) : (
              <>
                <Link href="/sign-in?redirect=%2Fdashboard" className={SOLID}>Sign in</Link>
                <Link href="/sign-up?redirect=%2Fdashboard" className={LIGHT}>Create account</Link>
              </>
            )}
          </div>

          <div className="mt-14 grid gap-5 md:grid-cols-2">
            {SERVICES.map((service) => (
              <article key={service.id} className="flex flex-col rounded-3xl bg-white p-7 lg:p-9">
                <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">
                  {service.title}
                </h2>
                <ul className="mb-8 mt-5 list-disc space-y-1.5 pl-5 marker:text-home-accent">
                  {service.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
                <Link
                  href={dashboardHref}
                  aria-label={`Get started with ${service.title}`}
                  className={cn("mt-auto w-fit", SOLID)}
                >
                  Get started
                </Link>
              </article>
            ))}
          </div>

          <section className="mt-16 grid gap-10 md:grid-cols-2">
            <div>
              <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Recent work</h2>
              <p className="mt-2 max-w-[30em] leading-normal">
                <a
                  href="https://clarecreated.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn("rounded-md font-semibold underline underline-offset-4", FOCUS)}
                >
                  ClareCreated
                </a>
                , a full website for a social media influencer. I handled the design, build, SEO and
                launch.
              </p>
            </div>
            <div>
              <h2 className="text-[26px] font-semibold tracking-[-0.02em]">Questions first?</h2>
              <p className="mt-2">
                Send me an email:{" "}
                <EmailReveal className={cn("rounded-md underline underline-offset-4", FOCUS)} />
              </p>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};

export default Services;
