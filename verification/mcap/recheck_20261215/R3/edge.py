import sys, psycopg
sys.path.insert(0,'/home/user/saniti/apps/terminal-publisher')
import fnstamp
c=psycopg.connect('postgresql://postgres@127.0.0.1:55433/postgres',autocommit=True)
c.execute('DROP SCHEMA public CASCADE; CREATE SCHEMA public')
def d(sql): c.execute(sql)
d('CREATE FUNCTION public.leaf_q(d date) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$')
d('CREATE FUNCTION public.leaf_dyn(d date) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$')
d('CREATE FUNCTION public.leaf_atomic(d date) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$')
d('CREATE FUNCTION public.leaf_cmt(d date) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$')
d('CREATE FUNCTION public.leaf_plain(d date) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$')
d('''CREATE FUNCTION public.top_edge(d date) RETURNS int LANGUAGE plpgsql AS $$ DECLARE r int; BEGIN
  SELECT public."leaf_q"(d) INTO r;
  EXECUTE format('SELECT public.%I($1)', 'leaf_dyn') INTO r USING d;
  RETURN leaf_plain(d); END $$''')
d('CREATE FUNCTION public.top_atomic(d date) RETURNS int LANGUAGE sql BEGIN ATOMIC SELECT public.leaf_atomic(d); END')
print('members top_edge :', [r[0] for r in c.execute(fnstamp.closure_names_sql(['top_edge']))])
print('members top_atomic:', [r[0] for r in c.execute(fnstamp.closure_names_sql(['top_atomic']))])
print('prosrc of top_atomic is null/empty:', c.execute("select prosrc, prosqlbody is not null from pg_proc where proname='top_atomic'").fetchone())
# search_path: stamp value itself differs?
a=c.execute('SELECT '+fnstamp.closure_sql(['top_edge'])).fetchone()[0]
c.execute('SET search_path = pg_catalog')
b=c.execute('SELECT '+fnstamp.closure_sql(['top_edge'])).fetchone()[0]
print('stamp default search_path vs pg_catalog equal:', a==b, a, b)
