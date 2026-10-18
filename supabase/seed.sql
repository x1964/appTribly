-- ===========================================================================
-- Tribly — seed data (safe, idempotent, non-fabricated)
-- ===========================================================================
-- Seeds the *curated skill catalogue*. This is real reference data the product
-- needs: discovery filters, profile skills, tribe tags and session topics are
-- all restricted to these slugs, which is what keeps filters meaningful.
--
-- No users, metrics, testimonials or usage statistics are seeded here.
-- Optional demo content for local exploration lives in supabase/seed.demo.sql.
-- ===========================================================================

insert into public.skills (slug, name, category) values
  ('javascript', 'JavaScript', 'language'),
  ('typescript', 'TypeScript', 'language'),
  ('python', 'Python', 'language'),
  ('go', 'Go', 'language'),
  ('rust', 'Rust', 'language'),
  ('java', 'Java', 'language'),
  ('csharp', 'C#', 'language'),
  ('cpp', 'C++', 'language'),
  ('php', 'PHP', 'language'),
  ('ruby', 'Ruby', 'language'),
  ('kotlin', 'Kotlin', 'language'),
  ('swift', 'Swift', 'language'),
  ('sql', 'SQL', 'language'),
  ('bash', 'Shell scripting', 'language'),

  ('react', 'React', 'frontend'),
  ('next.js', 'Next.js', 'frontend'),
  ('vue', 'Vue', 'frontend'),
  ('svelte', 'Svelte', 'frontend'),
  ('angular', 'Angular', 'frontend'),
  ('astro', 'Astro', 'frontend'),
  ('tailwind-css', 'Tailwind CSS', 'frontend'),
  ('html-css', 'HTML & CSS', 'frontend'),
  ('state-management', 'Client state management', 'frontend'),
  ('web-performance', 'Web performance', 'frontend'),

  ('node.js', 'Node.js', 'backend'),
  ('nestjs', 'NestJS', 'backend'),
  ('django', 'Django', 'backend'),
  ('fastapi', 'FastAPI', 'backend'),
  ('laravel', 'Laravel', 'backend'),
  ('spring-boot', 'Spring Boot', 'backend'),
  ('rest-apis', 'REST APIs', 'backend'),
  ('graphql', 'GraphQL', 'backend'),
  ('grpc', 'gRPC', 'backend'),
  ('realtime', 'Realtime systems', 'backend'),
  ('background-jobs', 'Background jobs', 'backend'),

  ('postgresql', 'PostgreSQL', 'database'),
  ('mysql', 'MySQL', 'database'),
  ('mongodb', 'MongoDB', 'database'),
  ('redis', 'Redis', 'database'),
  ('sqlite', 'SQLite', 'database'),
  ('supabase', 'Supabase', 'database'),
  ('prisma', 'Prisma', 'database'),
  ('data-modelling', 'Data modelling', 'database'),

  ('react-native', 'React Native', 'mobile'),
  ('flutter', 'Flutter', 'mobile'),
  ('swiftui', 'SwiftUI', 'mobile'),
  ('jetpack-compose', 'Android Jetpack Compose', 'mobile'),

  ('pytorch', 'PyTorch', 'ai_ml'),
  ('tensorflow', 'TensorFlow', 'ai_ml'),
  ('langchain', 'LangChain', 'ai_ml'),
  ('llm-applications', 'LLM applications', 'ai_ml'),
  ('rag', 'Retrieval Augmented Generation', 'ai_ml'),
  ('hugging-face', 'Hugging Face', 'ai_ml'),
  ('mlops', 'MLOps', 'ai_ml'),

  ('docker', 'Docker', 'devops'),
  ('kubernetes', 'Kubernetes', 'devops'),
  ('aws', 'AWS', 'devops'),
  ('gcp', 'Google Cloud', 'devops'),
  ('azure', 'Azure', 'devops'),
  ('terraform', 'Terraform', 'devops'),
  ('github-actions', 'GitHub Actions', 'devops'),
  ('ci-cd', 'CI/CD', 'devops'),
  ('linux', 'Linux', 'devops'),
  ('observability', 'Observability', 'devops'),

  ('figma', 'Figma', 'design'),
  ('design-systems', 'Design systems', 'design'),
  ('ux-research', 'UX research', 'design'),
  ('prototyping', 'Prototyping', 'design'),
  ('accessibility', 'Accessibility', 'design'),
  ('motion-design', 'Motion design', 'design'),
  ('brand-identity', 'Brand identity', 'design'),

  ('jest', 'Jest', 'testing'),
  ('vitest', 'Vitest', 'testing'),
  ('playwright', 'Playwright', 'testing'),
  ('cypress', 'Cypress', 'testing'),
  ('tdd', 'Test-driven development', 'testing'),
  ('e2e-testing', 'End-to-end testing', 'testing'),

  ('git', 'Git', 'tooling'),
  ('github', 'GitHub', 'tooling'),
  ('monorepo', 'Monorepos', 'tooling'),
  ('vite', 'Vite', 'tooling'),
  ('build-tools', 'Build tooling', 'tooling'),
  ('developer-experience', 'Developer experience', 'tooling'),

  ('product-discovery', 'Product discovery', 'product'),
  ('roadmapping', 'Roadmapping', 'product'),
  ('product-analytics', 'Product analytics', 'product'),
  ('indie-hacking', 'Indie hacking', 'product'),
  ('technical-writing', 'Technical writing', 'product'),
  ('community-building', 'Community building', 'product')
on conflict (slug) do update
  set name = excluded.name,
      category = excluded.category;
